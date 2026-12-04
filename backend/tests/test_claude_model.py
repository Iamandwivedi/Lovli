"""The Claude model id lives in exactly one place.

Offline: the Anthropic client is replaced by a fake, so nothing is sent.
"""
from __future__ import annotations

import ast
import asyncio
import re
import types
from pathlib import Path

import anthropic
import pytest

import llm_service as lm


def _run(coro):
    return asyncio.get_event_loop_policy().new_event_loop().run_until_complete(coro)


def test_exactly_one_model_id_literal_in_the_service():
    """Eight copies of a hardcoded id is how a retired model stayed in the code.
    Any new literal has to be the constant, so the next bump is one line."""
    tree = ast.parse(Path(lm.__file__).read_text())
    literals = [
        node.value
        for node in ast.walk(tree)
        if isinstance(node, ast.Constant)
        and isinstance(node.value, str)
        and re.fullmatch(r"claude-[a-z0-9.-]+", node.value)
    ]
    assert literals == [lm.DEFAULT_CLAUDE_MODEL]


def test_default_is_an_alias_not_a_dated_snapshot():
    assert not re.search(r"-\d{8}$", lm.DEFAULT_CLAUDE_MODEL)


class _FakeAnthropic:
    """Stands in for AsyncAnthropic and records what model it was asked for."""

    calls: list[dict] = []

    def __init__(self, *args, **kwargs):
        self.messages = types.SimpleNamespace(create=self._create)

    async def _create(self, **kwargs):
        type(self).calls.append(kwargs)
        return types.SimpleNamespace(content=[types.SimpleNamespace(type="text", text="ok")])


@pytest.fixture()
def fake_anthropic(monkeypatch):
    _FakeAnthropic.calls = []
    monkeypatch.setattr(anthropic, "AsyncAnthropic", _FakeAnthropic)
    monkeypatch.setenv("ANTHROPIC_API_KEY", "test-key-not-real")
    return _FakeAnthropic


def test_unset_env_uses_the_constant(fake_anthropic, monkeypatch):
    monkeypatch.delenv("CLAUDE_MODEL", raising=False)
    assert _run(lm._ask_anthropic("hi")) == "ok"
    assert [c["model"] for c in fake_anthropic.calls] == [lm.DEFAULT_CLAUDE_MODEL]


def test_env_var_overrides_the_constant(fake_anthropic, monkeypatch):
    monkeypatch.setenv("CLAUDE_MODEL", "some-other-model")
    assert _run(lm._ask_anthropic("hi")) == "ok"
    assert [c["model"] for c in fake_anthropic.calls] == ["some-other-model"]
