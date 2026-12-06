"""A model that answers with unusable JSON twice is a model failure: a 503.

Replies, decode and the feature tools ask the model for JSON. A first answer
that does not parse, or parses into the wrong shape, is asked again once with
a stricter prompt. When the second answer was unusable too, the parse error
itself escaped the service, and the route answered a bare plain text
"Internal Server Error" (500) instead of its usual JSON 503.

Offline: stub db, real JWTs, and the real Anthropic SDK talking to a scripted
fake transport.
"""
from __future__ import annotations

import asyncio
import json
import logging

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
PRIVATE_MARKER = "zebra-umbrella-private-text"

_LEGACY = {"replies": ["r1", "r2", "r3"], "tone_notes": "playful"}
_RICH = {
    "read": {
        "situation": "interested signals",
        "temperature": "interested",
        "signals": ["asked follow-up"],
        "outcome": ["will keep flirt going"],
    },
    "replies": [
        {"text": "r1", "label": "Safe"},
        {"text": "r2", "label": "Flirty"},
        {"text": "r3", "label": "Bold"},
    ],
    "tone_notes": "playful match",
    "wingman_advice": "Lead with the flirty one and ask about the weekend",
}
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

# Answers the service cannot use, by what is wrong with them.
BAD_ANSWERS = {
    "prose": "Sure! Here are three replies you could send her.",
    "wrong_shape": json.dumps({"answer": "nope"}),
    "a_list": json.dumps(["r1", "r2", "r3"]),
}

_REPLY_FORM = {"platform": "instagram", "vibe": "Playful", "language": "Hinglish",
               "manual_text": "her: kya plan hai?"}

# route -> (how to call it, the 503 body the app already knows, a usable answer)
ROUTES = {
    "generate-replies": (
        lambda c, h: c.post("/api/generate-replies", data=_REPLY_FORM, headers=h),
        "Lovli couldn't generate replies right now. Try again.",
        _LEGACY,
    ),
    "generate-replies-rich": (
        lambda c, h: c.post(
            "/api/generate-replies", data={**_REPLY_FORM, "rich": "true"}, headers=h
        ),
        "Lovli couldn't generate replies right now. Try again.",
        _RICH,
    ),
    "decode": (
        lambda c, h: c.post("/api/decode", data={"manual_text": "her: maybe later"}, headers=h),
        "Lovli couldn't decode this right now. Try again.",
        _DECODE,
    ),
    "feature": (
        lambda c, h: c.post(
            "/api/feature",
            data={"feature_id": "red_flag_check", "manual_text": "she replied a day late"},
            headers=h,
        ),
        "Lovli couldn't work through this right now. Try again.",
        _FEATURE,
    ),
}
ALL_ROUTES = sorted(ROUTES)

# The three public functions that ask the model for JSON.
PUBLIC = {
    "replies": lambda: lm.generate_replies(
        lm.LovliRequest(platform="whatsapp", vibe="Playful", language="Hinglish", manual_text=CHAT)
    ),
    "replies_rich": lambda: lm.generate_replies(
        lm.LovliRequest(platform="whatsapp", vibe="Playful", language="Hinglish",
                        manual_text=CHAT, rich=True)
    ),
    "decode": lambda: lm.decode_situation(lm.DecodeRequest(manual_text=CHAT)),
    "feature": lambda: lm.generate_feature(
        lm.FeatureRequest(feature_id="red_flag_check", manual_text=CHAT)
    ),
}


def _run(coro):
    return asyncio.get_event_loop_policy().new_event_loop().run_until_complete(coro)


class Wire:
    """A fake Anthropic that gives the scripted answers in order. The last one repeats."""

    def __init__(self) -> None:
        self.requests: list[httpx.Request] = []
        self.answers: list[str] = []

    def handle(self, request: httpx.Request) -> httpx.Response:
        self.requests.append(request)
        text = self.answers[min(len(self.requests), len(self.answers)) - 1]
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


@pytest.fixture()
def wire(monkeypatch):
    w = Wire()
    real_client = anthropic.AsyncAnthropic

    def offline_client(**kwargs):
        return real_client(
            http_client=httpx.AsyncClient(transport=httpx.MockTransport(w.handle)), **kwargs
        )

    monkeypatch.setattr(anthropic, "AsyncAnthropic", offline_client)
    monkeypatch.setenv("ANTHROPIC_API_KEY", "offline-test-not-a-key")
    monkeypatch.setenv("LLM_PROVIDER", "anthropic")
    for name in ("CLAUDE_MODEL", "CLAUDE_EFFORT", "ANTHROPIC_BASE_URL",
                 "EMERGENT_LLM_KEY", "LLM_BUDGET_SECONDS"):
        monkeypatch.delenv(name, raising=False)
    return w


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
    # Answer like the real server does. The default test client would raise
    # an unhandled error into the test instead of showing the 500.
    return TestClient(srv.app, raise_server_exceptions=False)


@pytest.fixture()
def account(client):
    r = client.post(
        "/api/auth/signup",
        json={"name": "Priya", "email": "priya@example.com", "password": "a-test-password"},
    )
    assert r.status_code == 200, r.text
    body = r.json()
    return body["user"]["id"], {"Authorization": f"Bearer {body['access_token']}"}


def _count(raw: MemDb, user_id: str) -> int:
    return next(u for u in raw.users.docs if u["id"] == user_id)["daily_generation_count"]


def _generations(raw: MemDb, user_id: str) -> list[dict]:
    return [d for d in raw.generations.docs if d.get("user_id") == user_id]


@pytest.mark.parametrize("route", ALL_ROUTES)
class TestThroughTheRoute:
    @pytest.mark.parametrize("bad", sorted(BAD_ANSWERS))
    def test_unusable_twice_is_the_usual_503_and_counts_nothing(
        self, route, bad, client, raw, account, wire
    ):
        call, detail, _good = ROUTES[route]
        user_id, headers = account
        wire.answers = [BAD_ANSWERS[bad]]

        r = call(client, headers)

        assert len(wire.requests) == 2, "asked once, then once more, and no further"
        assert r.status_code == 503, r.text
        assert r.headers["content-type"] == "application/json"
        assert r.json() == {"detail": detail}
        assert _count(raw, user_id) == 0
        assert _generations(raw, user_id) == []
        assert "reply_generated" not in [e["type"] for e in raw.conversation_events.docs]

    def test_control_a_usable_second_answer_is_a_200_counted_once(
        self, route, client, raw, account, wire
    ):
        call, _detail, good = ROUTES[route]
        user_id, headers = account
        wire.answers = [BAD_ANSWERS["prose"], json.dumps(good)]

        r = call(client, headers)

        assert r.status_code == 200, r.text
        assert len(wire.requests) == 2
        assert _count(raw, user_id) == 1
        assert len(_generations(raw, user_id)) == 1

    def test_trying_again_after_the_503_works(self, route, client, raw, account, wire):
        call, _detail, good = ROUTES[route]
        user_id, headers = account
        wire.answers = [BAD_ANSWERS["wrong_shape"]]
        assert call(client, headers).status_code == 503

        wire.requests.clear()
        wire.answers = [json.dumps(good)]
        assert call(client, headers).status_code == 200
        assert _count(raw, user_id) == 1


@pytest.mark.parametrize("name", sorted(PUBLIC))
class TestTheServiceError:
    @pytest.mark.parametrize("bad", sorted(BAD_ANSWERS))
    def test_it_is_the_error_the_routes_turn_into_a_503(self, name, bad, wire):
        wire.answers = [BAD_ANSWERS[bad]]

        with pytest.raises(lm.LovliLlmError) as err:
            _run(PUBLIC[name]())

        assert "twice" in str(err.value)
        assert len(wire.requests) == 2


class TestWhatTheErrorSays:
    """The routes log this error. It must describe the failure without
    repeating anything the model wrote, which can quote the user's chat."""

    def test_no_answer_text_in_the_error_or_the_log(self, client, account, wire, caplog):
        # A label outside the allowed set. The validation error names it.
        answer = json.loads(json.dumps(_RICH))
        answer["replies"][0]["label"] = PRIVATE_MARKER
        wire.answers = [json.dumps(answer)]
        _user_id, headers = account

        with pytest.raises(lm.LovliLlmError) as err:
            _run(PUBLIC["replies_rich"]())
        assert PRIVATE_MARKER not in str(err.value)

        with caplog.at_level(logging.DEBUG):
            r = ROUTES["generate-replies-rich"][0](client, headers)
        assert r.status_code == 503
        assert PRIVATE_MARKER not in caplog.text

    def test_it_names_which_kind_of_unusable(self, wire):
        wire.answers = [BAD_ANSWERS["prose"]]
        with pytest.raises(lm.LovliLlmError, match="JSONDecodeError"):
            _run(PUBLIC["decode"]())

        wire.answers = [BAD_ANSWERS["wrong_shape"]]
        with pytest.raises(lm.LovliLlmError, match="LovliValidationError"):
            _run(PUBLIC["decode"]())


class TestNoFallbackToEmergent:
    def test_unusable_json_is_not_a_reason_to_try_the_other_provider(self, wire, monkeypatch):
        """Emergent is tried only after errors that look temporary, judged by
        words and numbers in the error text such as "503". A parse error's
        own text carries a character position, which can be that number."""
        monkeypatch.setenv("LLM_PROVIDER", "auto")
        monkeypatch.setenv("EMERGENT_LLM_KEY", "offline-test-not-a-key")
        # Fails to parse at character 503.
        wire.answers = ["{" + " " * 502 + "oops"]
        with pytest.raises(json.JSONDecodeError, match=r"char 503"):
            lm.parse_lovli_json(wire.answers[0])

        async def emergent_must_not_run(*args, **kwargs):
            raise AssertionError("fell back to Emergent on unusable JSON")

        monkeypatch.setattr(lm, "_generate_emergent", emergent_must_not_run)

        with pytest.raises(lm.LovliLlmError) as err:
            _run(PUBLIC["replies"]())
        assert "503" not in str(err.value)
        assert len(wire.requests) == 2
