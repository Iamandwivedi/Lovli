"""What the four direct Anthropic calls put on the wire.

Offline. The real Anthropic SDK builds each request, and a fake transport
catches it before it leaves the process, so these assertions are about the
exact JSON body Anthropic would receive, not about a mock's keyword arguments.
"""
from __future__ import annotations

import asyncio
import json
import logging

import anthropic
import httpx
import pytest

import llm_service as lm
from scripts import smoke_llm

CHAT = "Them: are you free on Saturday?\nMe: haha maybe"
PRIVATE_MARKER = "zebra-umbrella-private-text"

_LEGACY_REPLIES = {"replies": ["r1", "r2", "r3"], "tone_notes": "playful"}
_RICH_REPLIES = {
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


def _run(coro):
    return asyncio.get_event_loop_policy().new_event_loop().run_until_complete(coro)


def _answer_for(body: dict) -> str:
    """A valid answer for whichever function sent this request."""
    system = body.get("system")
    if system == lm.ASK_LOVLI_SYSTEM_PROMPT:
        return "Say yes, and keep it light."
    if system == lm.DECODE_SYSTEM_PROMPT:
        return json.dumps(_DECODE)
    if system == lm.FEATURE_SYSTEM_PROMPT:
        return json.dumps(_FEATURE)
    prompt = body["messages"][-1]["content"][-1]["text"]
    return json.dumps(_RICH_REPLIES if '"read"' in prompt else _LEGACY_REPLIES)


class Wire:
    """Everything the SDK tried to send, plus knobs for the fake response."""

    def __init__(self) -> None:
        self.requests: list[httpx.Request] = []
        self.stop_reason = "end_turn"
        self.leading_thinking_block = False

    @property
    def bodies(self) -> list[dict]:
        return [json.loads(r.content) for r in self.requests]

    def handle(self, request: httpx.Request) -> httpx.Response:
        self.requests.append(request)
        body = json.loads(request.content)
        content = []
        if self.leading_thinking_block:
            content.append({"type": "thinking", "thinking": "", "signature": "sig"})
        text = _answer_for(body)
        if self.stop_reason == "max_tokens":
            text = text[: len(text) // 2]  # cut off part way, like the real thing
        content.append({"type": "text", "text": text})
        return httpx.Response(
            200,
            json={
                "id": "msg_offline",
                "type": "message",
                "role": "assistant",
                "model": body["model"],
                "content": content,
                "stop_reason": self.stop_reason,
                "stop_sequence": None,
                "usage": {"input_tokens": 321, "output_tokens": 123},
            },
        )


@pytest.fixture()
def wire(monkeypatch):
    w = Wire()
    real_client = anthropic.AsyncAnthropic

    def offline_client(**kwargs):
        # The backend now passes its own max_retries. These tests still want none.
        kwargs["max_retries"] = 0
        return real_client(
            http_client=httpx.AsyncClient(transport=httpx.MockTransport(w.handle)),
            **kwargs,
        )

    monkeypatch.setattr(anthropic, "AsyncAnthropic", offline_client)
    monkeypatch.setenv("ANTHROPIC_API_KEY", "offline-test-not-a-key")
    for name in ("CLAUDE_MODEL", "CLAUDE_EFFORT", "ANTHROPIC_BASE_URL", "EMERGENT_LLM_KEY"):
        monkeypatch.delenv(name, raising=False)
    monkeypatch.setenv("LLM_PROVIDER", "anthropic")
    return w


# name -> (the direct call, the max_tokens it must send)
CALLS = {
    "replies": (
        lambda: lm._generate_anthropic(
            lm.LovliRequest(platform="whatsapp", vibe="Playful", language="Hinglish", manual_text=CHAT)
        ),
        3000,
    ),
    "replies_rich": (
        lambda: lm._generate_anthropic(
            lm.LovliRequest(platform="whatsapp", vibe="Playful", language="Hinglish",
                            manual_text=CHAT, rich=True)
        ),
        3000,
    ),
    "ask_lovli": (lambda: lm._ask_anthropic(lm._build_ask_prompt("should I say yes?", [], None)), 1500),
    "decode": (lambda: lm._decode_anthropic(lm.DecodeRequest(manual_text=CHAT), False), 2500),
    "feature": (
        lambda: lm._feature_anthropic(
            lm.FeatureRequest(feature_id="red_flag_check", manual_text=CHAT), False
        ),
        2500,
    ),
}
ALL = sorted(CALLS)


@pytest.mark.parametrize("name", ALL)
class TestRequestBody:
    def test_default_request(self, name, wire):
        call, max_tokens = CALLS[name]
        _run(call())

        assert len(wire.requests) == 1
        assert wire.requests[0].url.host == "api.anthropic.com"
        body = wire.bodies[0]
        assert body["model"] == lm.DEFAULT_CLAUDE_MODEL
        assert body["max_tokens"] == max_tokens
        assert body["thinking"] == {"type": "between_tools"}
        assert body["output_config"] == {"effort": "medium"}

    def test_nothing_the_model_rejects_is_sent(self, name, wire):
        _run(CALLS[name][0]())
        body = wire.bodies[0]
        assert body["thinking"].get("type") != "disabled"
        assert set(body["thinking"]) == {"type"}, "between_tools takes no other field"
        for rejected in ("temperature", "top_p", "top_k", "tool_choice"):
            assert rejected not in body
        assert body["messages"][-1]["role"] == "user", "no assistant prefill"
        assert set(body) == {"model", "max_tokens", "system", "messages", "thinking", "output_config"}

    def test_cut_off_reply_is_a_clear_error(self, name, wire):
        wire.stop_reason = "max_tokens"
        call, max_tokens = CALLS[name]
        with pytest.raises(lm.LovliLlmError) as err:
            _run(call())
        message = str(err.value)
        assert "stop_reason=max_tokens" in message
        assert str(max_tokens) in message
        assert len(wire.requests) == 1

    def test_answer_is_read_past_a_leading_thinking_block(self, name, wire):
        wire.leading_thinking_block = True
        assert _run(CALLS[name][0]())


class TestEffort:
    @pytest.mark.parametrize("value,sent", [
        ("low", "low"), ("medium", "medium"), ("high", "high"), ("  HIGH ", "high"),
    ])
    def test_env_var_overrides_the_default(self, wire, monkeypatch, value, sent):
        monkeypatch.setenv("CLAUDE_EFFORT", value)
        _run(CALLS["ask_lovli"][0]())
        assert wire.bodies[0]["output_config"] == {"effort": sent}

    @pytest.mark.parametrize("value", ["xhigh", "max", "turbo", "0"])
    def test_a_level_the_api_would_reject_falls_back_with_a_warning(
        self, wire, monkeypatch, caplog, value
    ):
        """xhigh and max are real levels, but a 400 together with between_tools."""
        monkeypatch.setenv("CLAUDE_EFFORT", value)
        with caplog.at_level(logging.WARNING, logger="lovli.llm"):
            _run(CALLS["ask_lovli"][0]())
        assert wire.bodies[0]["output_config"] == {"effort": lm.DEFAULT_CLAUDE_EFFORT}
        assert "CLAUDE_EFFORT" in caplog.text

    def test_empty_means_the_default(self, wire, monkeypatch):
        monkeypatch.setenv("CLAUDE_EFFORT", "")
        _run(CALLS["ask_lovli"][0]())
        assert wire.bodies[0]["output_config"] == {"effort": "medium"}

    def test_default_is_one_constant(self):
        assert lm.DEFAULT_CLAUDE_EFFORT == "medium"
        assert lm.DEFAULT_CLAUDE_EFFORT in lm.ALLOWED_CLAUDE_EFFORTS


class TestModelOverride:
    def test_between_tools_is_only_sent_to_a_model_that_takes_it(self, wire, monkeypatch):
        """Every other model answers between_tools with a 400."""
        monkeypatch.setenv("CLAUDE_MODEL", "some-other-model")
        _run(CALLS["ask_lovli"][0]())
        body = wire.bodies[0]
        assert body["model"] == "some-other-model"
        assert "thinking" not in body
        assert body["output_config"] == {"effort": "medium"}

    def test_a_prefixed_sonnet_5_5_id_still_gets_it(self, wire, monkeypatch):
        monkeypatch.setenv("CLAUDE_MODEL", f"anthropic.{lm.DEFAULT_CLAUDE_MODEL}")
        _run(CALLS["ask_lovli"][0]())
        assert wire.bodies[0]["thinking"] == {"type": "between_tools"}


class TestTruncationThroughThePublicFunctions:
    def test_a_cut_off_reply_is_not_retried(self, wire):
        """The retry is for bad JSON. Asking again at the same limit would only
        pay for a second cut off answer."""
        wire.stop_reason = "max_tokens"
        with pytest.raises(lm.LovliLlmError, match="stop_reason=max_tokens"):
            _run(lm.generate_replies(
                lm.LovliRequest(platform="whatsapp", vibe="Playful", language="Hinglish", manual_text=CHAT)
            ))
        assert len(wire.requests) == 1

    def test_a_cut_off_reply_does_not_fall_back_to_emergent(self, wire, monkeypatch):
        wire.stop_reason = "max_tokens"
        monkeypatch.setenv("LLM_PROVIDER", "auto")
        monkeypatch.setenv("EMERGENT_LLM_KEY", "offline-test-not-a-key")

        async def emergent_must_not_run(*args, **kwargs):
            raise AssertionError("fell back to Emergent on a truncation")

        monkeypatch.setattr(lm, "_generate_emergent", emergent_must_not_run)
        with pytest.raises(lm.LovliLlmError, match="stop_reason=max_tokens"):
            _run(lm.generate_replies(
                lm.LovliRequest(platform="whatsapp", vibe="Playful", language="Hinglish", manual_text=CHAT)
            ))


class TestCallLog:
    def test_one_metadata_line_per_call_and_no_chat_text(self, wire, caplog):
        with caplog.at_level(logging.INFO, logger="lovli.llm"):
            _run(lm._decode_anthropic(lm.DecodeRequest(manual_text=PRIVATE_MARKER), False))

        records = [r for r in caplog.records if hasattr(r, "llm_call")]
        assert len(records) == 1
        assert records[0].llm_call == {
            "what": "decode",
            "model": lm.DEFAULT_CLAUDE_MODEL,
            "effort": "medium",
            "stop_reason": "end_turn",
            "input_tokens": 321,
            "output_tokens": 123,
            "max_tokens": 2500,
            "seconds": records[0].llm_call["seconds"],
        }
        assert PRIVATE_MARKER in wire.requests[0].content.decode(), "the marker did go to the model"
        assert PRIVATE_MARKER not in caplog.text
        assert _DECODE["vibe_headline"] not in caplog.text

    def test_truncation_is_logged_with_its_stop_reason(self, wire, caplog):
        wire.stop_reason = "max_tokens"
        with caplog.at_level(logging.INFO, logger="lovli.llm"):
            with pytest.raises(lm.LovliLlmError):
                _run(CALLS["ask_lovli"][0]())
        assert "stop_reason=max_tokens" in caplog.text


class TestSmokeScript:
    """The script is for a human to run against the real API. Here it runs
    against the fake transport, to prove it works and where it sends."""

    def test_four_functions_four_requests_all_to_anthropic(self, wire, capsys):
        assert _run(smoke_llm._main()) == 0

        assert [r.url.host for r in wire.requests] == ["api.anthropic.com"] * 4
        assert {b["system"] for b in wire.bodies} == {
            lm.LOVLI_SYSTEM_PROMPT, lm.ASK_LOVLI_SYSTEM_PROMPT,
            lm.DECODE_SYSTEM_PROMPT, lm.FEATURE_SYSTEM_PROMPT,
        }
        out = capsys.readouterr().out
        for name in ("replies", "ask_lovli", "decode", "feature"):
            assert name in out
        assert "stop_reason=end_turn" in out
        assert "in=321" in out and "out=123/" in out
        assert "4 of 4" in out

    def test_reports_a_cut_off_reply_and_exits_nonzero(self, wire, capsys):
        wire.stop_reason = "max_tokens"
        assert _run(smoke_llm._main()) == 1
        out = capsys.readouterr().out
        assert "stop_reason=max_tokens" in out
        assert "FAILED" in out
        assert len(wire.requests) == 4, "one request each, no retries"

    def test_refuses_without_a_key(self, wire, monkeypatch):
        monkeypatch.delenv("ANTHROPIC_API_KEY")
        with pytest.raises(SystemExit):
            _run(smoke_llm._main())
        assert wire.requests == []

    @pytest.mark.parametrize("base_url", ["https://api.lovli.in", "http://localhost:8000"])
    def test_refuses_to_be_pointed_at_another_host(self, wire, monkeypatch, base_url):
        monkeypatch.setenv("ANTHROPIC_BASE_URL", base_url)
        with pytest.raises(SystemExit):
            _run(smoke_llm._main())
        assert wire.requests == []

    def test_never_mentions_the_lovli_api_in_code(self):
        """It imports llm_service only. No server import, no Lovli host."""
        import ast
        from pathlib import Path

        tree = ast.parse(Path(smoke_llm.__file__).read_text())
        imported = {
            alias.name for node in ast.walk(tree) if isinstance(node, ast.Import) for alias in node.names
        } | {node.module for node in ast.walk(tree) if isinstance(node, ast.ImportFrom)}
        assert "server" not in imported
        assert not imported & {"requests", "httpx", "motor", "pymongo"}
        docstring = tree.body[0].value  # explains the rule in words, so skip it
        strings = [
            n.value for n in ast.walk(tree)
            if isinstance(n, ast.Constant) and isinstance(n.value, str) and n is not docstring
        ]
        assert not any("lovli.in" in s for s in strings)
