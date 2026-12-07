"""The model step of a request has one time budget, shorter than the app's wait.

The app gives up on a request after 60 seconds. Without a limit of its own the
backend kept waiting on Anthropic far longer (the SDK default is 10 minutes,
tried three times), so a slow call could never come back as a plain "try
again". These tests pin the budget: one number for the whole model step of a
request, the stricter retry after a bad JSON answer included.

Offline. Two stand-ins for Anthropic:

- `silent` is a real socket that accepts a request and never answers, reached
  through the real SDK and the real HTTP client. Nothing is mocked.
- `wire` is a scripted fake transport, for the cases that need a particular
  sequence of answers.
"""
from __future__ import annotations

import asyncio
import json
import logging
import socketserver
import threading
import time

import anthropic
import httpx
import pytest
from fastapi.testclient import TestClient

import llm_service as lm
import server as srv
from db.guards import tenant_guarded
from engine import memory as mem
from engine.memory_context import clear_memory_context_cache
from tests._memstub import MemDb

CHAT = "Them: are you free on Saturday?\nMe: haha maybe"

# The mobile client's axios timeout, mobile/src/api/client.ts.
APP_GIVES_UP_AFTER_SECONDS = 60

_REPLIES = {"replies": ["r1", "r2", "r3"], "tone_notes": "playful"}
_DECODE = {
    "vibe_label": "Mixed signals",
    "vibe_headline": "Warm, but slow to reply.",
    "positive_signs": ["Asks questions back"],
    "watch_outs": ["Long gaps"],
    "whats_really_going_on": "Interested, busy.",
    "next_move": {"wingman": "Keep it light.", "likely_outcome": "A reply by evening."},
}
_FEATURE = {
    "verdict": "Mild, but fixable.",
    "points": [{"text": "One late reply is not a pattern.", "tone": "neutral"}],
    "actions": ["Ask directly."],
    "replies": [],
}

# The four public functions the routes await.
PUBLIC = {
    "replies": lambda: lm.generate_replies(
        lm.LovliRequest(platform="whatsapp", vibe="Playful", language="Hinglish", manual_text=CHAT)
    ),
    "ask_lovli": lambda: lm.ask_lovli("should I say yes?", []),
    "decode": lambda: lm.decode_situation(lm.DecodeRequest(manual_text=CHAT)),
    "feature": lambda: lm.generate_feature(
        lm.FeatureRequest(feature_id="red_flag_check", manual_text=CHAT)
    ),
}
# The three that ask again when the first answer is not valid JSON.
JSON_CALLERS = {"replies": _REPLIES, "decode": _DECODE, "feature": _FEATURE}


def _run(coro):
    return asyncio.get_event_loop_policy().new_event_loop().run_until_complete(coro)


def _timed(coro_factory):
    """Run it, expect LovliLlmError, return (the error, seconds it took)."""
    started = time.monotonic()
    with pytest.raises(lm.LovliLlmError) as err:
        _run(coro_factory())
    return err.value, time.monotonic() - started


@pytest.fixture(autouse=True)
def direct_anthropic(monkeypatch):
    monkeypatch.setenv("ANTHROPIC_API_KEY", "offline-test-not-a-key")
    monkeypatch.setenv("LLM_PROVIDER", "anthropic")
    for name in ("CLAUDE_MODEL", "CLAUDE_EFFORT", "ANTHROPIC_BASE_URL",
                 "EMERGENT_LLM_KEY", "LLM_BUDGET_SECONDS"):
        monkeypatch.delenv(name, raising=False)


# ---- the constant and its env override ------------------------------------------

class TestTheBudgetNumber:
    def test_default_ends_before_the_app_gives_up(self):
        assert lm.DEFAULT_LLM_BUDGET_SECONDS == 45
        assert lm.DEFAULT_LLM_BUDGET_SECONDS < APP_GIVES_UP_AFTER_SECONDS

    def test_unset_means_the_default(self):
        assert lm._llm_budget_seconds() == lm.DEFAULT_LLM_BUDGET_SECONDS

    @pytest.mark.parametrize("value,seconds", [("20", 20.0), (" 12.5 ", 12.5), ("50", 50.0)])
    def test_env_var_overrides_the_default(self, monkeypatch, value, seconds):
        monkeypatch.setenv("LLM_BUDGET_SECONDS", value)
        assert lm._llm_budget_seconds() == seconds

    @pytest.mark.parametrize("value", ["abc", "0", "-3", "nan", "inf", "45s"])
    def test_a_value_that_is_not_a_positive_number_falls_back_with_a_warning(
        self, monkeypatch, caplog, value
    ):
        monkeypatch.setenv("LLM_BUDGET_SECONDS", value)
        with caplog.at_level(logging.WARNING, logger="lovli.llm"):
            assert lm._llm_budget_seconds() == lm.DEFAULT_LLM_BUDGET_SECONDS
        assert "LLM_BUDGET_SECONDS" in caplog.text

    def test_empty_means_the_default(self, monkeypatch):
        monkeypatch.setenv("LLM_BUDGET_SECONDS", "")
        assert lm._llm_budget_seconds() == lm.DEFAULT_LLM_BUDGET_SECONDS

    def test_sdk_retries_are_fewer_than_the_sdk_default(self):
        assert lm.ANTHROPIC_MAX_RETRIES < anthropic.DEFAULT_MAX_RETRIES


# ---- an Anthropic that never answers (real socket, real SDK) ----------------------

# How long the silent server holds a connection before dropping it. Longer
# than any budget used below, short enough that the unfixed code (which waits
# for the drop and then tries twice more) still finishes and fails cleanly.
HOLD_SECONDS = 2.0
BUDGET = 0.4
# Generous for a slow CI box, and still far below one HOLD_SECONDS.
MUST_RETURN_WITHIN = 1.5


class _Silent(socketserver.ThreadingTCPServer):
    daemon_threads = True
    allow_reuse_address = True

    def __init__(self):
        self.connections = 0
        self.stop = threading.Event()
        super().__init__(("127.0.0.1", 0), _SilentHandler)


class _SilentHandler(socketserver.BaseRequestHandler):
    def handle(self):
        self.server.connections += 1
        self.request.settimeout(HOLD_SECONDS)
        try:
            self.request.recv(1 << 20)
        except OSError:
            pass
        self.server.stop.wait(HOLD_SECONDS)


@pytest.fixture()
def silent(monkeypatch):
    server = _Silent()
    threading.Thread(target=server.serve_forever, daemon=True).start()
    monkeypatch.setenv("ANTHROPIC_BASE_URL", f"http://127.0.0.1:{server.server_address[1]}")
    monkeypatch.setenv("LLM_BUDGET_SECONDS", str(BUDGET))
    yield server
    server.stop.set()
    server.shutdown()
    server.server_close()


@pytest.mark.parametrize("name", sorted(PUBLIC))
class TestAnthropicNeverAnswers:
    def test_the_call_gives_up_at_the_budget(self, name, silent):
        error, seconds = _timed(PUBLIC[name])

        assert seconds < MUST_RETURN_WITHIN, f"still waiting after {seconds:.1f}s"
        assert "timed out" in str(error).lower()
        assert "LLM_BUDGET_SECONDS" in str(error)
        assert silent.connections == 1, "no second attempt once the time is spent"


# ---- through the routes: a 503, and nothing counted -------------------------------

@pytest.fixture()
def raw(monkeypatch):
    stub = MemDb()
    monkeypatch.setenv("DB_TENANT_GUARD", "enforce")
    monkeypatch.setattr(srv, "db", tenant_guarded(stub))
    monkeypatch.setattr(mem, "schedule_rebuild", lambda *a, **k: None)
    monkeypatch.setattr(mem, "_FORGOTTEN_USERS", set())
    clear_memory_context_cache()
    return stub


@pytest.fixture()
def client(raw):
    return TestClient(srv.app)


def _signup(client):
    r = client.post(
        "/api/auth/signup",
        json={"name": "Priya", "email": "priya@example.com", "password": "a-test-password"},
    )
    assert r.status_code == 200, r.text
    body = r.json()
    return body["user"]["id"], {"Authorization": f"Bearer {body['access_token']}"}


# route -> (how to call it, the 503 body the app already knows, where a result is stored)
ROUTES = {
    "generate-replies": (
        lambda c, h: c.post(
            "/api/generate-replies",
            data={"platform": "instagram", "vibe": "Playful", "language": "Hinglish",
                  "manual_text": "her: kya plan hai?"},
            headers=h,
        ),
        "Lovli couldn't generate replies right now. Try again.",
        "generations",
    ),
    "ask-lovli": (
        lambda c, h: c.post("/api/ask-lovli", json={"message": "should I text her?"}, headers=h),
        "Lovli couldn't reply right now. Try again.",
        "ask_threads",
    ),
    "decode": (
        lambda c, h: c.post("/api/decode", data={"manual_text": "her: maybe later"}, headers=h),
        "Lovli couldn't decode this right now. Try again.",
        "generations",
    ),
    "feature": (
        lambda c, h: c.post(
            "/api/feature",
            data={"feature_id": "red_flag_check", "manual_text": "she replied a day late"},
            headers=h,
        ),
        "Lovli couldn't work through this right now. Try again.",
        "generations",
    ),
}


@pytest.mark.parametrize("route", sorted(ROUTES))
class TestSlowModelThroughTheRoute:
    def test_503_with_the_usual_body_and_nothing_counted(self, route, client, raw, silent):
        call, detail, collection = ROUTES[route]
        user_id, headers = _signup(client)

        started = time.monotonic()
        r = call(client, headers)
        seconds = time.monotonic() - started

        assert seconds < MUST_RETURN_WITHIN, f"the route was still waiting after {seconds:.1f}s"
        assert r.status_code == 503
        assert r.json() == {"detail": detail}
        user = next(u for u in raw.users.docs if u["id"] == user_id)
        assert user["daily_generation_count"] == 0
        assert [d for d in raw[collection].docs if d.get("user_id") == user_id] == []
        assert "reply_generated" not in [e["type"] for e in raw.conversation_events.docs]


# ---- scripted answers ---------------------------------------------------------------

class Wire:
    """A fake Anthropic that follows a script, one step per request. The last
    step repeats. Records each request and the HTTP timeout it was sent with."""

    def __init__(self) -> None:
        self.requests: list[httpx.Request] = []
        self.script: list = []

    @property
    def read_timeouts(self) -> list[float]:
        return [r.extensions["timeout"]["read"] for r in self.requests]

    async def handle(self, request: httpx.Request) -> httpx.Response:
        self.requests.append(request)
        step = self.script[min(len(self.requests), len(self.script)) - 1]
        return await step(request)


def answer(text: str, after: float = 0.0):
    async def step(request: httpx.Request) -> httpx.Response:
        await asyncio.sleep(after)
        return httpx.Response(
            200,
            json={
                "id": "msg_offline",
                "type": "message",
                "role": "assistant",
                "model": json.loads(request.content)["model"],
                "content": [{"type": "text", "text": text}],
                "stop_reason": "end_turn",
                "stop_sequence": None,
                "usage": {"input_tokens": 10, "output_tokens": 10},
            },
        )
    return step


async def hang(request: httpx.Request) -> httpx.Response:
    await asyncio.sleep(3600)
    raise AssertionError("unreachable")


async def overloaded(request: httpx.Request) -> httpx.Response:
    # retry-after-ms keeps the SDK's pause between tries to a millisecond.
    return httpx.Response(
        529,
        headers={"retry-after-ms": "1"},
        json={"type": "error", "error": {"type": "overloaded_error", "message": "Overloaded"}},
    )


@pytest.fixture()
def wire(monkeypatch):
    w = Wire()
    real_client = anthropic.AsyncAnthropic

    def offline_client(**kwargs):
        # Only the transport is swapped. Timeout and retry settings are the
        # ones the backend chose.
        return real_client(
            http_client=httpx.AsyncClient(transport=httpx.MockTransport(w.handle)), **kwargs
        )

    monkeypatch.setattr(anthropic, "AsyncAnthropic", offline_client)
    return w


class TestOneBudgetForTheWholeModelStep:
    @pytest.mark.parametrize("name", sorted(JSON_CALLERS))
    def test_the_retry_after_bad_json_spends_what_is_left_not_a_fresh_budget(
        self, name, wire, monkeypatch
    ):
        monkeypatch.setenv("LLM_BUDGET_SECONDS", "1.0")
        wire.script = [answer("this is not json", after=0.6), hang]

        error, seconds = _timed(PUBLIC[name])

        assert len(wire.requests) == 2, "bad JSON is asked again once"
        assert "timed out" in str(error).lower()
        # A fresh budget for the second request would end at 1.6 seconds.
        assert seconds < 1.4
        first, second = wire.read_timeouts
        assert first <= 1.0
        assert second < 0.5, "the second request may only use the 0.4s that is left"

    @pytest.mark.parametrize("name", sorted(JSON_CALLERS))
    def test_a_retry_that_fits_still_works(self, name, wire, monkeypatch):
        monkeypatch.setenv("LLM_BUDGET_SECONDS", "5")
        wire.script = [answer("this is not json"), answer(json.dumps(JSON_CALLERS[name]))]

        assert _run(PUBLIC[name]())
        assert len(wire.requests) == 2

    def test_an_answer_inside_the_budget_is_returned(self, wire, monkeypatch):
        monkeypatch.setenv("LLM_BUDGET_SECONDS", "5")
        wire.script = [answer("Say yes, and keep it light.", after=0.05)]

        assert _run(PUBLIC["ask_lovli"]()) == "Say yes, and keep it light."

    def test_a_direct_call_on_its_own_is_bounded_too(self, wire, monkeypatch):
        """scripts/smoke_llm.py calls the direct functions, with no public
        function around them to start the clock."""
        monkeypatch.setenv("LLM_BUDGET_SECONDS", "0.3")
        wire.script = [hang]

        error, seconds = _timed(
            lambda: lm._ask_anthropic(lm._build_ask_prompt("should I say yes?", [], None))
        )

        assert seconds < 1.2
        assert "timed out" in str(error).lower()

    def test_default_http_timeout_is_the_budget_not_ten_minutes(self, wire):
        wire.script = [answer("Say yes.")]
        _run(PUBLIC["ask_lovli"]())

        assert 0 < wire.read_timeouts[0] <= lm.DEFAULT_LLM_BUDGET_SECONDS


class TestSdkRetries:
    def test_a_fast_failure_is_tried_once_more_and_no_further(self, wire, monkeypatch):
        monkeypatch.setenv("LLM_BUDGET_SECONDS", "5")
        wire.script = [overloaded]

        error, _seconds = _timed(PUBLIC["ask_lovli"])

        assert len(wire.requests) == 1 + lm.ANTHROPIC_MAX_RETRIES == 2
        assert "overloaded" in str(error).lower()

    def test_one_overloaded_answer_does_not_fail_the_request(self, wire, monkeypatch):
        monkeypatch.setenv("LLM_BUDGET_SECONDS", "5")
        wire.script = [overloaded, answer("Say yes.")]

        assert _run(PUBLIC["ask_lovli"]()) == "Say yes."
        assert len(wire.requests) == 2


class TestEmergentFallbackSharesTheBudget:
    def test_a_slow_anthropic_does_not_start_a_second_wait_on_emergent(self, wire, monkeypatch):
        monkeypatch.setenv("LLM_PROVIDER", "auto")
        monkeypatch.setenv("EMERGENT_LLM_KEY", "offline-test-not-a-key")
        monkeypatch.setenv("LLM_BUDGET_SECONDS", "0.3")
        wire.script = [hang]
        emergent_calls = []

        async def emergent(*args, **kwargs):
            emergent_calls.append(1)
            await asyncio.sleep(3600)

        monkeypatch.setattr(lm, "_generate_emergent", emergent)
        error, seconds = _timed(PUBLIC["replies"])

        assert seconds < 1.2
        assert "timed out" in str(error).lower()
        assert emergent_calls == []

    def test_emergent_alone_is_bounded(self, monkeypatch):
        monkeypatch.setenv("LLM_PROVIDER", "emergent")
        monkeypatch.setenv("LLM_BUDGET_SECONDS", "0.3")

        async def emergent(*args, **kwargs):
            await asyncio.sleep(3600)

        monkeypatch.setattr(lm, "_generate_emergent", emergent)
        error, seconds = _timed(PUBLIC["replies"])

        assert seconds < 1.2
        assert "timed out" in str(error).lower()
