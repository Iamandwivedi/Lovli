"""One provider: Anthropic, and nobody else.

The app asks the user to agree that what they share goes to Anthropic. That
is only true while this service can reach no other recipient, so these tests
fail if a second provider or a fallback comes back.

Offline: the Anthropic SDK is pointed at a fake transport, as in
tests/test_llm_request_params.py.
"""
from __future__ import annotations

import asyncio
import inspect
import json

import anthropic
import httpx
import pytest

import llm_service as lm

CHAT = "her: free this saturday?\nme: maybe"

_REPLIES = {"replies": ["one", "two", "three"], "tone_notes": "light"}
_DECODE = {
    "vibe_label": "Mixed signals",
    "vibe_headline": "She is interested but careful.",
    "positive_signs": ["She asked first."],
    "watch_outs": ["Short answers."],
    "whats_really_going_on": "She is testing the water.",
    "next_move": {"wingman": "Say yes.", "likely_outcome": "A plan."},
}
_FEATURE = {
    "verdict": "All clear, no red flags.",
    "points": [{"tone": "positive", "text": "She asked first."}],
    "actions": ["Say yes."],
    "replies": [],
}


def _answer_for(body: dict) -> str:
    system = body.get("system")
    if system == lm.ASK_LOVLI_SYSTEM_PROMPT:
        return "Say yes."
    if system == lm.DECODE_SYSTEM_PROMPT:
        return json.dumps(_DECODE)
    if system == lm.FEATURE_SYSTEM_PROMPT:
        return json.dumps(_FEATURE)
    return json.dumps(_REPLIES)


@pytest.fixture()
def hosts(monkeypatch):
    """Every host a request was sent to."""
    seen: list[str] = []

    def handle(request: httpx.Request) -> httpx.Response:
        seen.append(request.url.host)
        body = json.loads(request.content)
        return httpx.Response(
            200,
            json={
                "id": "msg_offline",
                "type": "message",
                "role": "assistant",
                "model": body["model"],
                "content": [{"type": "text", "text": _answer_for(body)}],
                "stop_reason": "end_turn",
                "stop_sequence": None,
                "usage": {"input_tokens": 1, "output_tokens": 1},
            },
        )

    real_client = anthropic.AsyncAnthropic

    def offline_client(**kwargs):
        kwargs["max_retries"] = 0
        return real_client(
            http_client=httpx.AsyncClient(transport=httpx.MockTransport(handle)),
            **kwargs,
        )

    monkeypatch.setattr(anthropic, "AsyncAnthropic", offline_client)
    monkeypatch.setenv("ANTHROPIC_API_KEY", "offline-test-not-a-key")
    for name in ("CLAUDE_MODEL", "CLAUDE_EFFORT", "ANTHROPIC_BASE_URL", "LLM_BUDGET_SECONDS"):
        monkeypatch.delenv(name, raising=False)
    return seen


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


class TestNoSecondProviderInTheCode:
    def test_nothing_in_the_service_is_named_for_another_provider(self):
        assert [name for name in dir(lm) if "emergent" in name.lower()] == []

    def test_the_source_imports_no_other_provider(self):
        source = inspect.getsource(lm)
        assert "emergentintegrations" not in source
        assert "import openai" not in source and "from openai" not in source

    def test_the_old_settings_are_not_read(self):
        source = inspect.getsource(lm)
        assert 'environ.get("LLM_PROVIDER")' not in source
        assert 'environ.get("EMERGENT_LLM_KEY")' not in source


@pytest.mark.parametrize("name", sorted(PUBLIC))
class TestEveryRequestGoesToAnthropic:
    def test_by_default(self, name, hosts):
        asyncio.run(PUBLIC[name]())
        assert hosts == ["api.anthropic.com"]

    @pytest.mark.parametrize("provider", ["emergent", "auto", "anything"])
    def test_whatever_the_old_settings_say(self, name, provider, hosts, monkeypatch):
        """A deployment that still carries the old variables changes nothing."""
        monkeypatch.setenv("LLM_PROVIDER", provider)
        monkeypatch.setenv("EMERGENT_LLM_KEY", "offline-test-not-a-key")
        asyncio.run(PUBLIC[name]())
        assert hosts == ["api.anthropic.com"]


class TestWithoutAnAnthropicKey:
    @pytest.mark.parametrize("name", sorted(PUBLIC))
    def test_the_call_fails_and_sends_nothing_anywhere(self, name, hosts, monkeypatch):
        monkeypatch.delenv("ANTHROPIC_API_KEY")
        monkeypatch.setenv("EMERGENT_LLM_KEY", "offline-test-not-a-key")
        with pytest.raises(lm.LovliLlmError, match="ANTHROPIC_API_KEY"):
            asyncio.run(PUBLIC[name]())
        assert hosts == []
