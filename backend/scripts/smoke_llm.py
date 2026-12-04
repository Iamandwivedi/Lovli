"""Smoke test for the four direct Anthropic calls: replies, Ask Lovli, decode, feature.

Makes ONE real request per function, straight to Anthropic, with the same
model, effort, thinking setting and max_tokens the backend uses in production.
For each it prints the model, stop_reason, input and output tokens, and seconds.

    cd backend && ANTHROPIC_API_KEY=sk-ant-... python -m scripts.smoke_llm

What it does and does not touch:
- It imports llm_service only. It never imports the server, never opens Mongo,
  and never calls api.lovli.in or any other Lovli host.
- It reads ANTHROPIC_API_KEY from the environment. It does not load a .env file.
- It refuses to run if ANTHROPIC_BASE_URL points anywhere but api.anthropic.com,
  so the four requests cannot be redirected through another host.
- It calls the direct functions, so there is no retry and no Emergent fallback:
  four functions, four requests.

This spends real money (four short requests). CLAUDE_MODEL and CLAUDE_EFFORT
are honoured, so set them to try a different model or effort level.

Exit code 0 when all four come back complete and valid, 1 otherwise.
"""
from __future__ import annotations

import asyncio
import logging
import os
import sys
import time
from pathlib import Path
from urllib.parse import urlparse

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import llm_service as lm  # noqa: E402

ANTHROPIC_HOST = "api.anthropic.com"

# Made up chat. Nothing here belongs to a real person.
SAMPLE_CHAT = (
    "Them: hey, sorry I went quiet this week, work was a lot\n"
    "Them: are you free on Saturday? there's a new cafe near Indiranagar\n"
    "Me: haha no worries"
)


class _CallCapture(logging.Handler):
    """llm_service logs one metadata record per request. Keep the latest."""

    def __init__(self) -> None:
        super().__init__(level=logging.INFO)
        self.last: dict | None = None

    def emit(self, record: logging.LogRecord) -> None:
        call = getattr(record, "llm_call", None)
        if isinstance(call, dict):
            self.last = call


def _check_environment() -> None:
    if not (os.environ.get("ANTHROPIC_API_KEY") or "").strip():
        sys.exit(
            "ANTHROPIC_API_KEY is not set. Run it as:\n"
            "  cd backend && ANTHROPIC_API_KEY=sk-ant-... python -m scripts.smoke_llm"
        )
    base_url = (os.environ.get("ANTHROPIC_BASE_URL") or "").strip()
    if base_url and urlparse(base_url).hostname != ANTHROPIC_HOST:
        sys.exit(
            f"ANTHROPIC_BASE_URL is set to {base_url!r}. This script only talks to "
            f"{ANTHROPIC_HOST}. Unset ANTHROPIC_BASE_URL and run it again."
        )


def _cases() -> list[tuple[str, int, object]]:
    """(name, max_tokens limit, zero-argument coroutine factory) per function."""
    return [
        (
            "replies",
            lm.MAX_TOKENS_REPLIES,
            lambda: lm._generate_anthropic(
                lm.LovliRequest(
                    platform="whatsapp",
                    vibe="Playful",
                    language="Hinglish",
                    manual_text=SAMPLE_CHAT,
                    rich=True,  # the mobile app always asks for the rich shape
                )
            ),
        ),
        (
            "ask_lovli",
            lm.MAX_TOKENS_ASK,
            lambda: lm._ask_anthropic(
                lm._build_ask_prompt(
                    "They went quiet for a week and now want to meet on Saturday. "
                    "Should I say yes straight away?",
                    [],
                    None,
                )
            ),
        ),
        (
            "decode",
            lm.MAX_TOKENS_DECODE,
            lambda: lm._decode_anthropic(lm.DecodeRequest(manual_text=SAMPLE_CHAT), False),
        ),
        (
            "feature",
            lm.MAX_TOKENS_FEATURE,
            lambda: lm._feature_anthropic(
                lm.FeatureRequest(feature_id="red_flag_check", manual_text=SAMPLE_CHAT), False
            ),
        ),
    ]


async def _run_one(name: str, limit: int, make_call, capture: _CallCapture) -> bool:
    capture.last = None
    started = time.monotonic()
    error: str | None = None
    try:
        await make_call()
    except Exception as exc:  # report every failure, then carry on to the next call
        error = f"{type(exc).__name__}: {exc}"
    elapsed = time.monotonic() - started

    call = capture.last or {}
    out_tokens = call.get("output_tokens")
    used = f"{out_tokens}/{limit}" if out_tokens is not None else f"?/{limit}"
    print(
        f"{name:<10} model={call.get('model', '?')}  "
        f"stop_reason={call.get('stop_reason', '?')}  "
        f"in={call.get('input_tokens', '?')}  out={used}  "
        f"seconds={call.get('seconds', round(elapsed, 2))}  "
        f"{'OK' if error is None else 'FAILED'}"
    )
    if error is not None:
        print(f"           {error}")
    return error is None


async def _main() -> int:
    _check_environment()
    capture = _CallCapture()
    llm_logger = logging.getLogger("lovli.llm")
    llm_logger.addHandler(capture)
    llm_logger.setLevel(logging.INFO)
    llm_logger.propagate = False  # the table below is the output

    model = os.environ.get("CLAUDE_MODEL", lm.DEFAULT_CLAUDE_MODEL)
    print(
        f"host={ANTHROPIC_HOST}  model={model}  effort={lm._claude_effort()}  "
        f"thinking={lm._thinking_param(model)}"
    )
    print("out= shows output tokens used / max_tokens limit for that call.\n")

    results = []
    for name, limit, make_call in _cases():
        results.append(await _run_one(name, limit, make_call, capture))

    passed = sum(results)
    print(f"\n{passed} of {len(results)} calls came back complete and valid.")
    return 0 if all(results) else 1


if __name__ == "__main__":
    sys.exit(asyncio.run(_main()))
