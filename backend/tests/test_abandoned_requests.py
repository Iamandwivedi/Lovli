"""A client that gives up on a generation must not pay for it.

The app stops waiting after 60 seconds and lets the user cancel sooner. The
server keeps working on the request either way. When the model finally
answers and nobody is listening, the result must not be stored and must not
use one of the user's daily replies.

Two harnesses, both offline (stub db, fake model, real JWTs):

- `Phone` drives the real ASGI app the way uvicorn does, and reports
  `http.disconnect` once the client has hung up. Fast and exact.
- `live` runs the app under a real uvicorn on a loopback socket and really
  closes the connection, to prove uvicorn reports a closed socket the way
  `Phone` assumes it does.
"""
from __future__ import annotations

import asyncio
import json
import socket
import threading
import time

import httpx
import pytest
import uvicorn
from fastapi.testclient import TestClient

import server as srv
from db.guards import tenant_guarded
from engine import memory as mem
from engine.memory_context import clear_memory_context_cache
from tests._memstub import MemDb

EMAIL = "priya@example.com"
PASSWORD = "a-test-password"

_DECODE_RESULT = {
    "vibe_label": "Mixed signals",
    "vibe_headline": "Warm, but slow to reply.",
    "positive_signs": ["Asks questions back"],
    "watch_outs": ["Long gaps"],
    "whats_really_going_on": "Interested, busy.",
    "next_move": {"wingman": "Keep it light.", "likely_outcome": "A reply by evening."},
}
_FEATURE_RESULT = {
    "verdict": "Mild, but fixable.",
    "points": [{"text": "One late reply is not a pattern.", "tone": "neutral"}],
    "actions": ["Ask directly."],
    "replies": [],
}

# route -> (srv attribute holding the model call, what the model returns,
#           path, httpx body kwargs, the collection the result is stored in)
ROUTES = {
    "generate-replies": (
        "generate_replies",
        {"replies": ["r1", "r2", "r3"], "tone_notes": "playful"},
        "/api/generate-replies",
        {"data": {"platform": "instagram", "vibe": "Playful", "language": "Hinglish",
                  "manual_text": "her: kya plan hai?", "client_local_date": "2026-12-07"}},
        "generations",
    ),
    "ask-lovli": (
        "ask_lovli",
        "Text her tomorrow.",
        "/api/ask-lovli",
        {"json": {"message": "should I text her?"}},
        "ask_threads",
    ),
    "decode": (
        "decode_situation",
        _DECODE_RESULT,
        "/api/decode",
        {"data": {"manual_text": "her: maybe later", "client_local_date": "2026-12-07"}},
        "generations",
    ),
    "feature": (
        "generate_feature",
        _FEATURE_RESULT,
        "/api/feature",
        {"data": {"feature_id": "red_flag_check", "manual_text": "she replied a day late",
                  "client_local_date": "2026-12-07"}},
        "generations",
    ),
}
ALL_ROUTES = sorted(ROUTES)


def _run(coro):
    return asyncio.get_event_loop_policy().new_event_loop().run_until_complete(coro)


@pytest.fixture()
def raw(monkeypatch):
    """The unguarded stub, for looking at what a request left behind."""
    stub = MemDb()
    monkeypatch.setenv("DB_TENANT_GUARD", "enforce")
    monkeypatch.setattr(srv, "db", tenant_guarded(stub))
    monkeypatch.setattr(mem, "schedule_rebuild", lambda *a, **k: None)
    monkeypatch.setattr(mem, "_FORGOTTEN_USERS", set())
    clear_memory_context_cache()
    return stub


@pytest.fixture()
def account(raw):
    """A signed up user: (user id, auth headers)."""
    r = TestClient(srv.app).post(
        "/api/auth/signup", json={"name": "Priya", "email": EMAIL, "password": PASSWORD}
    )
    assert r.status_code == 200, r.text
    body = r.json()
    return body["user"]["id"], {"Authorization": f"Bearer {body['access_token']}"}


def _request(route: str, headers: dict) -> httpx.Request:
    _attr, _result, path, body, _collection = ROUTES[route]
    return httpx.Request("POST", f"http://lovli.test{path}", headers=headers, **body)


def _count(raw: MemDb, user_id: str) -> int:
    return next(u for u in raw.users.docs if u["id"] == user_id)["daily_generation_count"]


def _stored(raw: MemDb, route: str, user_id: str) -> list[dict]:
    return [d for d in raw[ROUTES[route][4]].docs if d.get("user_id") == user_id]


def _events(raw: MemDb, user_id: str) -> list[str]:
    return [e["type"] for e in raw.conversation_events.docs if e.get("user_id") == user_id]


# ---- the ASGI harness ---------------------------------------------------------

class Phone:
    """One client connection, as the ASGI server describes it to the app.

    While connected, `receive` has nothing more to say once the body is read,
    so it waits. After `hang_up()` it answers `http.disconnect` at once. That
    is uvicorn's contract, checked for real in TestOverARealSocket below.
    """

    def __init__(self) -> None:
        self.gone = False
        self.status: int | None = None
        self.body = b""

    def hang_up(self) -> None:
        self.gone = True

    def json(self):
        return json.loads(self.body)

    async def send(self, request: httpx.Request) -> "Phone":
        unread = [{"type": "http.request", "body": request.read(), "more_body": False}]

        async def receive():
            if unread:
                return unread.pop()
            if not self.gone:
                await asyncio.Event().wait()  # connected and silent: wait for ever
            return {"type": "http.disconnect"}

        async def send(message):
            if message["type"] == "http.response.start":
                self.status = message["status"]
            elif message["type"] == "http.response.body":
                self.body += message.get("body", b"")

        scope = {
            "type": "http",
            "asgi": {"version": "3.0", "spec_version": "2.3"},
            "http_version": "1.1",
            "method": request.method,
            "scheme": "http",
            "path": request.url.path,
            "raw_path": request.url.raw_path,
            "query_string": request.url.query,
            "root_path": "",
            "headers": [(k.lower(), v) for k, v in request.headers.raw],
            "client": ("127.0.0.1", 50000),
            "server": ("lovli.test", 80),
        }
        await srv.app(scope, receive, send)
        return self


def _fake_model(monkeypatch, route: str, before_answering=None) -> list[int]:
    attr, result = ROUTES[route][0], ROUTES[route][1]
    calls: list[int] = []

    async def fake(*args, **kwargs):
        calls.append(1)
        if before_answering is not None:
            before_answering()
        return result

    monkeypatch.setattr(srv, attr, fake)
    return calls


@pytest.mark.parametrize("route", ALL_ROUTES)
class TestClientGone:
    def test_control_a_client_that_waits_is_stored_and_counted(
        self, route, raw, account, monkeypatch
    ):
        """Proves the harness reaches the writes, so 'nothing stored' below
        is not just a request that never got that far."""
        user_id, headers = account
        calls = _fake_model(monkeypatch, route)

        phone = _run(Phone().send(_request(route, headers)))

        assert phone.status == 200, phone.body
        assert calls == [1]
        assert len(_stored(raw, route, user_id)) == 1
        assert _count(raw, user_id) == 1
        assert _events(raw, user_id) == ["reply_requested", "reply_generated"]

    def test_client_hangs_up_while_the_model_is_thinking(
        self, route, raw, account, monkeypatch
    ):
        user_id, headers = account
        phone = Phone()
        calls = _fake_model(monkeypatch, route, before_answering=phone.hang_up)

        _run(phone.send(_request(route, headers)))

        assert calls == [1], "the request must get as far as the model call"
        assert _stored(raw, route, user_id) == [], "a result nobody saw was stored"
        assert _count(raw, user_id) == 0, "a result nobody saw used a daily reply"
        assert "reply_generated" not in _events(raw, user_id)
        # Nobody receives this. It only shows up in logs and in this harness.
        assert phone.status == srv.CLIENT_CLOSED_REQUEST == 499

    def test_trying_again_after_giving_up_counts_once(
        self, route, raw, account, monkeypatch
    ):
        """The reported bug: the abandoned attempt counted, then the retry
        counted again, so one visible result cost two daily replies."""
        user_id, headers = account
        first = Phone()
        _fake_model(monkeypatch, route, before_answering=first.hang_up)
        _run(first.send(_request(route, headers)))

        _fake_model(monkeypatch, route)
        second = _run(Phone().send(_request(route, headers)))

        assert second.status == 200, second.body
        assert _count(raw, user_id) == 1
        assert len(_stored(raw, route, user_id)) == 1

    def test_the_limit_is_not_reached_by_abandoned_requests(
        self, route, raw, account, monkeypatch
    ):
        user_id, headers = account
        for _ in range(srv.DAILY_LIMIT_FREE + 2):
            phone = Phone()
            _fake_model(monkeypatch, route, before_answering=phone.hang_up)
            _run(phone.send(_request(route, headers)))
            assert phone.status != 429

        assert _count(raw, user_id) == 0

    def test_a_failed_check_never_costs_a_reply_that_arrived(
        self, route, raw, account, monkeypatch
    ):
        """If asking 'are you still there' itself breaks, the request carries
        on as it always did. Losing a good answer would be the worse error."""
        user_id, headers = account
        _fake_model(monkeypatch, route)

        async def broken(self):
            raise RuntimeError("receive channel is broken")

        monkeypatch.setattr(srv.Request, "is_disconnected", broken)
        phone = _run(Phone().send(_request(route, headers)))

        assert phone.status == 200, phone.body
        assert _count(raw, user_id) == 1


class TestGoneBeforeTheModelFails:
    def test_a_model_error_is_still_a_503_and_counts_nothing(self, raw, account, monkeypatch):
        user_id, headers = account
        phone = Phone()

        async def failing(*args, **kwargs):
            phone.hang_up()
            raise srv.LovliLlmError("overloaded")

        monkeypatch.setattr(srv, "generate_replies", failing)
        _run(phone.send(_request("generate-replies", headers)))

        assert phone.status == 503
        assert _count(raw, user_id) == 0
        assert _stored(raw, "generate-replies", user_id) == []


# ---- the same thing over a real socket ------------------------------------------

class Live:
    """The app under a real uvicorn, on a loopback port, in a thread."""

    def __init__(self) -> None:
        self.request_done = threading.Event()
        self._sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        self._sock.bind(("127.0.0.1", 0))
        self.port = self._sock.getsockname()[1]

        async def app(scope, receive, send):
            try:
                await srv.app(scope, receive, send)
            finally:
                if scope["type"] == "http":
                    self.request_done.set()

        # Same HTTP implementation production picks (httptools, via "auto").
        # No startup hook: that would try to reach Mongo.
        self._server = uvicorn.Server(
            uvicorn.Config(app, lifespan="off", log_config=None, access_log=False)
        )
        self._thread = threading.Thread(
            target=lambda: asyncio.run(self._server.serve(sockets=[self._sock])),
            daemon=True,
        )

    def start(self) -> "Live":
        self._thread.start()
        deadline = time.monotonic() + 5
        while not self._server.started:
            assert time.monotonic() < deadline, "uvicorn did not start"
            time.sleep(0.01)
        return self

    def stop(self) -> None:
        self._server.should_exit = True
        self._thread.join(5)
        self._sock.close()

    def connect_and_send(self, request: httpx.Request) -> socket.socket:
        body = request.read()
        head = f"POST {request.url.raw_path.decode()} HTTP/1.1\r\n"
        for name, value in request.headers.items():
            if name.lower() not in ("host", "connection"):
                head += f"{name}: {value}\r\n"
        head += f"Host: 127.0.0.1:{self.port}\r\nConnection: close\r\n\r\n"
        conn = socket.create_connection(("127.0.0.1", self.port), timeout=5)
        conn.sendall(head.encode() + body)
        return conn


@pytest.fixture()
def live(raw):
    server = Live().start()
    yield server
    server.stop()


def _slow_model(monkeypatch, route: str):
    """A model call that is held open until the test lets it answer."""
    attr, result = ROUTES[route][0], ROUTES[route][1]
    thinking, may_answer = threading.Event(), threading.Event()

    async def fake(*args, **kwargs):
        thinking.set()
        while not may_answer.is_set():
            await asyncio.sleep(0.005)
        return result

    monkeypatch.setattr(srv, attr, fake)
    return thinking, may_answer


@pytest.mark.parametrize("route", ALL_ROUTES)
class TestOverARealSocket:
    def test_control_the_answer_arrives_and_is_counted(
        self, route, raw, account, live, monkeypatch
    ):
        user_id, headers = account
        thinking, may_answer = _slow_model(monkeypatch, route)

        conn = live.connect_and_send(_request(route, headers))
        assert thinking.wait(5), "the request never reached the model call"
        may_answer.set()
        reply = b""
        while chunk := conn.recv(65536):
            reply += chunk
        conn.close()

        assert reply.startswith(b"HTTP/1.1 200"), reply[:200]
        assert live.request_done.wait(5)
        assert _count(raw, user_id) == 1
        assert len(_stored(raw, route, user_id)) == 1

    def test_closing_the_connection_mid_request_counts_nothing(
        self, route, raw, account, live, monkeypatch
    ):
        user_id, headers = account
        thinking, may_answer = _slow_model(monkeypatch, route)

        conn = live.connect_and_send(_request(route, headers))
        assert thinking.wait(5), "the request never reached the model call"
        conn.close()  # the app's 60 second timeout, or the Cancel button
        time.sleep(0.2)  # the server reads the close on its next loop turn
        may_answer.set()

        assert live.request_done.wait(5), "the handler never finished"
        assert _stored(raw, route, user_id) == [], "a result nobody saw was stored"
        assert _count(raw, user_id) == 0, "a result nobody saw used a daily reply"
        assert "reply_generated" not in _events(raw, user_id)
