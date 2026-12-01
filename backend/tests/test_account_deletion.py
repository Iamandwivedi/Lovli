"""DELETE /api/auth/account: hard delete of one account and everything it owns.

Fully offline. The db is the in-memory stub wrapped in the real tenant guard
(enforce mode), so a filter the guard would reject in production fails here
too. Tokens are real JWTs going through the real auth dependency.
"""
from __future__ import annotations

import asyncio
import logging
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient

import server as srv
from db.guards import tenant_guarded
from db.schema import USER_OWNED_COLLECTIONS
from engine import memory as mem
from engine.memory import DERIVED_COLLECTIONS, record_conversation_event
from engine.memory_context import clear_memory_context_cache
from tests._memstub import MemDb

EMAIL = "priya@example.com"
OTHER_EMAIL = "rohan@example.com"
GOOGLE_EMAIL = "gauri@example.com"
PASSWORD = "old-password"

# Every collection that can hold a row for one account.
ACCOUNT_COLLECTIONS = (*USER_OWNED_COLLECTIONS, "password_resets", "waitlist", "users")


def _run(coro):
    return asyncio.get_event_loop_policy().new_event_loop().run_until_complete(coro)


@pytest.fixture()
def raw(monkeypatch):
    """The unguarded stub, for seeding and for looking at what is left."""
    stub = MemDb()
    monkeypatch.setenv("DB_TENANT_GUARD", "enforce")
    monkeypatch.setattr(srv, "db", tenant_guarded(stub))
    # schedule_rebuild spawns background tasks. Keep the route tests synchronous.
    monkeypatch.setattr(mem, "schedule_rebuild", lambda *a, **k: None)
    monkeypatch.setattr(mem, "_FORGOTTEN_USERS", set())
    clear_memory_context_cache()
    return stub


@pytest.fixture()
def client(raw):
    return TestClient(srv.app)


def _signup(client, email=EMAIL, name="Priya"):
    r = client.post(
        "/api/auth/signup", json={"name": name, "email": email, "password": PASSWORD}
    )
    assert r.status_code == 200, r.text
    body = r.json()
    return body["user"]["id"], {"Authorization": f"Bearer {body['access_token']}"}


def _google_signin(email=GOOGLE_EMAIL, sub="google-sub-1"):
    auth = _run(
        srv._finish_google_login(
            {"id": sub, "email": email, "verified_email": True, "name": "Gauri"}
        )
    )
    return auth.user.id, {"Authorization": f"Bearer {auth.access_token}"}


def _seed_everything(raw: MemDb, user_id: str, email: str) -> None:
    """One or more rows in every collection that can belong to an account."""
    now = datetime.now(timezone.utc)
    raw.memory_cards.docs.append({"id": f"card-{user_id}", "user_id": user_id, "nickname": "Aanya"})
    raw.generations.docs.append({"id": f"gen-{user_id}", "user_id": user_id, "feature_id": None})
    raw.ask_threads.docs.append({"user_id": user_id, "turns": [{"role": "user", "text": "hi"}]})
    for i in range(3):
        raw.conversation_events.docs.append(
            {"id": f"ev-{user_id}-{i}", "user_id": user_id, "type": "reply_copied", "payload": {}}
        )
    raw.memory_atoms.docs.append({"id": f"atom-{user_id}", "user_id": user_id, "domain": "tone", "key": "k"})
    raw.texting_profiles.docs.append({"user_id": user_id, "signal_count": 3})
    raw.tone_profiles.docs.append({"user_id": user_id})
    raw.phrase_rules.docs.append({"user_id": user_id})
    # A reset code row carries both keys. An older row might carry only one.
    raw.password_resets.docs.append(
        {"id": f"reset-{user_id}", "user_id": user_id, "email": email, "kind": "code",
         "expires_at": now + timedelta(minutes=15), "used": False}
    )
    raw.password_resets.docs.append({"id": f"reset-email-{user_id}", "email": email, "used": True})
    # Waitlist: joined while signed in with a different address, and joined
    # with the account's own address before ever signing up.
    raw.waitlist.docs.append({"id": f"wl-uid-{user_id}", "user_id": user_id, "email": f"alt-{email}", "type": "pro"})
    raw.waitlist.docs.append({"id": f"wl-email-{user_id}", "user_id": None, "email": email, "type": "pro"})


def _rows_for(raw: MemDb, user_id: str, email: str) -> dict[str, int]:
    """How many rows each collection still holds for this account."""
    out: dict[str, int] = {}
    for name in ACCOUNT_COLLECTIONS:
        out[name] = sum(
            1
            for d in raw[name].docs
            if d.get("user_id") == user_id or d.get("id") == user_id or d.get("email") == email
        )
    return out


def _delete(client, headers):
    return client.delete("/api/auth/account", headers=headers)


class TestCoverage:
    def test_every_user_owned_collection_is_in_the_registry(self):
        """The route walks USER_OWNED_COLLECTIONS. If one of these ever drops
        out of the schema registry, deletion would silently skip it."""
        assert {
            "memory_cards", "generations", "ask_threads", "user_preferences",
            "conversation_events", *DERIVED_COLLECTIONS,
        } <= set(USER_OWNED_COLLECTIONS)


class TestDeleteAccount:
    def test_returns_ok_and_empties_every_collection(self, client, raw):
        user_id, headers = _signup(client)
        _seed_everything(raw, user_id, EMAIL)
        before = _rows_for(raw, user_id, EMAIL)
        assert all(n > 0 for n in before.values()), before

        r = _delete(client, headers)
        assert r.status_code == 200
        assert r.json() == {"ok": True}
        assert _rows_for(raw, user_id, EMAIL) == {name: 0 for name in ACCOUNT_COLLECTIONS}

    def test_data_written_through_the_real_routes_is_deleted(self, client, raw, monkeypatch):
        async def _no_mail(*a, **k):
            return None

        monkeypatch.setattr(srv, "send_password_reset_email", _no_mail)
        user_id, headers = _signup(client)
        assert client.post("/api/memory-cards", json={"nickname": "Aanya"}, headers=headers).status_code == 200
        assert client.put(
            "/api/ask-thread", json={"turns": [{"role": "user", "text": "hi"}]}, headers=headers
        ).status_code == 200
        assert client.post(
            "/api/events", json={"type": "tone_selected", "payload": {"tone": "Funny"}}, headers=headers
        ).status_code == 200
        assert client.post(
            "/api/waitlist", json={"email": "someone-else@example.com", "type": "pro"}, headers=headers
        ).status_code == 200
        assert client.post("/api/auth/forgot-password", json={"email": EMAIL}).status_code == 200
        before = _rows_for(raw, user_id, EMAIL)
        for name in ("memory_cards", "ask_threads", "conversation_events", "user_preferences",
                     "waitlist", "password_resets", "users"):
            assert before[name] >= 1, (name, before)

        assert _delete(client, headers).status_code == 200
        assert _rows_for(raw, user_id, EMAIL) == {name: 0 for name in ACCOUNT_COLLECTIONS}

    def test_second_users_data_is_untouched_everywhere(self, client, raw):
        user_id, headers = _signup(client)
        other_id, other_headers = _signup(client, OTHER_EMAIL, "Rohan")
        _seed_everything(raw, user_id, EMAIL)
        _seed_everything(raw, other_id, OTHER_EMAIL)
        other_before = _rows_for(raw, other_id, OTHER_EMAIL)
        assert all(n > 0 for n in other_before.values()), other_before

        assert _delete(client, headers).status_code == 200

        assert _rows_for(raw, other_id, OTHER_EMAIL) == other_before
        me = client.get("/api/auth/me", headers=other_headers)
        assert me.status_code == 200
        assert me.json()["email"] == OTHER_EMAIL

    def test_no_memory_reset_event_is_left_behind(self, client, raw):
        user_id, headers = _signup(client)
        _seed_everything(raw, user_id, EMAIL)
        assert _delete(client, headers).status_code == 200
        assert [d for d in raw.conversation_events.docs if d.get("user_id") == user_id] == []
        assert [d for d in raw.conversation_events.docs if d.get("type") == "memory_reset"] == []

    def test_google_only_account_can_be_deleted(self, client, raw):
        user_id, headers = _google_signin()
        stored = next(d for d in raw.users.docs if d["id"] == user_id)
        assert not stored.get("hashed_password")
        _seed_everything(raw, user_id, GOOGLE_EMAIL)

        r = _delete(client, headers)
        assert r.status_code == 200
        assert r.json() == {"ok": True}
        assert _rows_for(raw, user_id, GOOGLE_EMAIL) == {name: 0 for name in ACCOUNT_COLLECTIONS}

    def test_logs_the_user_id_and_never_the_email(self, client, raw, caplog):
        user_id, headers = _signup(client)
        with caplog.at_level(logging.INFO):
            assert _delete(client, headers).status_code == 200
        deletion_lines = [r.getMessage() for r in caplog.records if "account deleted" in r.getMessage()]
        assert len(deletion_lines) == 1
        assert user_id in deletion_lines[0]
        assert EMAIL not in caplog.text
        assert "priya" not in caplog.text.lower()


class TestAuth:
    def test_no_token_is_401(self, client, raw):
        assert client.delete("/api/auth/account").status_code == 401

    def test_garbage_token_is_401(self, client, raw):
        r = client.delete("/api/auth/account", headers={"Authorization": "Bearer nope"})
        assert r.status_code == 401

    def test_second_call_with_the_same_token_is_401_not_500(self, client, raw):
        _user_id, headers = _signup(client)
        assert _delete(client, headers).status_code == 200
        assert _delete(client, headers).status_code == 401

    def test_user_document_goes_last_so_a_failure_can_be_retried(self, raw, monkeypatch):
        client = TestClient(srv.app, raise_server_exceptions=False)
        user_id, headers = _signup(client)
        _seed_everything(raw, user_id, EMAIL)

        async def boom(*a, **k):
            raise RuntimeError("simulated mongo outage")

        healthy = raw.waitlist.delete_many
        monkeypatch.setattr(raw.waitlist, "delete_many", boom)
        assert _delete(client, headers).status_code == 500
        # The account is still there, so the same token still authenticates.
        assert any(d["id"] == user_id for d in raw.users.docs)

        monkeypatch.setattr(raw.waitlist, "delete_many", healthy)
        assert _delete(client, headers).status_code == 200
        assert _rows_for(raw, user_id, EMAIL) == {name: 0 for name in ACCOUNT_COLLECTIONS}


class TestStaleToken:
    """auth.get_current_user_id only checks the signature, so the JWT of a
    deleted account stays valid until it expires. It must not be useful."""

    @pytest.fixture()
    def stale(self, client, raw, monkeypatch):
        user_id, headers = _signup(client)
        _seed_everything(raw, user_id, EMAIL)
        assert _delete(client, headers).status_code == 200
        # As if the server restarted: only the database remembers the deletion.
        monkeypatch.setattr(mem, "_FORGOTTEN_USERS", set())
        return user_id, headers

    def test_old_token_no_longer_works_on_auth_me(self, client, stale):
        _user_id, headers = stale
        assert client.get("/api/auth/me", headers=headers).status_code == 401

    def test_read_routes_that_load_the_user_are_401(self, client, stale):
        _user_id, headers = stale
        assert client.get("/api/bootstrap", headers=headers).status_code == 401
        assert client.get("/api/usage", headers=headers).status_code == 401

    def test_no_write_route_recreates_data(self, client, raw, stale):
        user_id, headers = stale
        attempts = [
            client.post("/api/events", json={"type": "tone_selected", "payload": {}}, headers=headers),
            client.delete("/api/memory", headers=headers),
            client.get("/api/preferences", headers=headers),
            client.patch("/api/preferences", json={"goal": "Fix things"}, headers=headers),
            client.put("/api/ask-thread", json={"turns": [{"role": "user", "text": "hi"}]}, headers=headers),
            client.post("/api/memory-cards", json={"nickname": "Aanya"}, headers=headers),
            client.patch("/api/auth/onboarding", json={"language_preference": "English"}, headers=headers),
            client.patch("/api/settings", json={"name": "Ghost"}, headers=headers),
        ]
        assert [r.status_code for r in attempts] == [401] * len(attempts)
        assert client.post("/api/memory/pause", json={"paused": True}, headers=headers).status_code == 200
        assert _rows_for(raw, user_id, EMAIL) == {name: 0 for name in ACCOUNT_COLLECTIONS}

    def test_waitlist_does_not_tie_a_row_to_the_dead_account(self, client, raw, stale):
        user_id, headers = stale
        r = client.post(
            "/api/waitlist", json={"email": "new-person@example.com", "type": "pro"}, headers=headers
        )
        assert r.status_code == 200  # open endpoint, a dead token is not an error
        row = next(d for d in raw.waitlist.docs if d["email"] == "new-person@example.com")
        assert row["user_id"] is None
        assert all(d.get("user_id") != user_id for d in raw.waitlist.docs)


class TestSignUpAgain:
    def test_same_email_signs_up_again_as_a_brand_new_empty_account(self, client, raw):
        old_id, old_headers = _signup(client)
        _seed_everything(raw, old_id, EMAIL)
        assert _delete(client, old_headers).status_code == 200

        new_id, new_headers = _signup(client)
        assert new_id != old_id
        boot = client.get("/api/bootstrap", headers=new_headers)
        assert boot.status_code == 200
        body = boot.json()
        assert body["user"]["email"] == EMAIL
        assert body["user"]["onboarding_complete"] is False
        assert body["memory_cards"] == []
        assert body["recent_results"] == []
        assert body["ask_thread"] == []
        assert body["usage"]["daily_generation_count"] == 0
        assert client.get("/api/memory-cards", headers=new_headers).json() == []
        assert client.get("/api/memory/summary", headers=new_headers).json()["event_count"] == 0
        # The old token did not come back to life with the address.
        assert client.get("/api/auth/me", headers=old_headers).status_code == 401
        # Nothing of the old account is left under its id.
        assert all(d.get("user_id") != old_id for name in ACCOUNT_COLLECTIONS for d in raw[name].docs)

    def test_same_email_can_log_in_with_the_new_password_only(self, client, raw):
        _old_id, old_headers = _signup(client)
        assert _delete(client, old_headers).status_code == 200
        r = client.post("/api/auth/login", json={"email": EMAIL, "password": PASSWORD})
        assert r.status_code == 401  # the account is gone, not deactivated

    def test_same_google_account_comes_back_as_a_brand_new_account(self, client, raw):
        old_id, old_headers = _google_signin()
        _seed_everything(raw, old_id, GOOGLE_EMAIL)
        assert _delete(client, old_headers).status_code == 200

        new_id, new_headers = _google_signin()
        assert new_id != old_id
        boot = client.get("/api/bootstrap", headers=new_headers).json()
        assert boot["memory_cards"] == []
        assert boot["ask_thread"] == []
        assert len([d for d in raw.users.docs if d["email"] == GOOGLE_EMAIL]) == 1

    def test_deleted_password_account_can_return_through_google(self, client, raw):
        old_id, old_headers = _signup(client, GOOGLE_EMAIL, "Gauri")
        assert _delete(client, old_headers).status_code == 200
        new_id, _headers = _google_signin()
        assert new_id != old_id
        stored = next(d for d in raw.users.docs if d["id"] == new_id)
        assert stored["auth_provider"] == "google"
        assert not stored.get("hashed_password")


class TestPendingRebuild:
    """The debounced rebuild upserts derived documents. One that is pending
    when the account is deleted must not put them back."""

    @pytest.fixture(autouse=True)
    def _engine(self, monkeypatch):
        monkeypatch.setattr(mem, "_REBUILD_DEBOUNCE_SECONDS", 0.05)
        monkeypatch.setattr(mem, "_REBUILD_STATE", {})
        monkeypatch.setattr(mem, "_FORGOTTEN_USERS", set())
        clear_memory_context_cache()

    @staticmethod
    async def _derived_rows(db, user_id) -> int:
        total = 0
        for name in DERIVED_COLLECTIONS:
            total += await db[name].count_documents({"user_id": user_id})
        return total

    @staticmethod
    async def _wipe(db, user_id) -> None:
        for name in USER_OWNED_COLLECTIONS:
            await db[name].delete_many({"user_id": user_id})

    def test_control_a_pending_rebuild_does_write_derived_documents(self):
        """Proves the next tests are not passing by accident."""
        db, uid = MemDb(), "rebuild-control"

        async def run():
            await record_conversation_event(db, user_id=uid, type="tone_selected", payload={"tone": "Funny"})
            await asyncio.sleep(0.3)
            assert await self._derived_rows(db, uid) > 0

        _run(run())

    def test_rebuild_still_in_its_debounce_sleep_is_neutralised(self):
        db, uid = MemDb(), "rebuild-sleeping"

        async def run():
            await record_conversation_event(db, user_id=uid, type="tone_selected", payload={"tone": "Funny"})
            task = mem._REBUILD_STATE[uid]["task"]
            # Let the task start, so it really is parked in its debounce sleep
            # and not merely created.
            await asyncio.sleep(0.01)
            assert task is not None and not task.done()

            await mem.forget_user(uid)
            await self._wipe(db, uid)
            await asyncio.sleep(0.3)

            assert task.done()
            assert uid not in mem._REBUILD_STATE
            assert await self._derived_rows(db, uid) == 0
            assert await db.conversation_events.count_documents({"user_id": uid}) == 0

        _run(run())

    def test_rebuild_already_replaying_is_awaited_before_the_wipe(self, monkeypatch):
        db, uid = MemDb(), "rebuild-replaying"
        started = asyncio.Event()
        real_rebuild = mem.rebuild_user_memory

        async def slow_rebuild(db_, user_id):
            started.set()
            await asyncio.sleep(0.1)
            return await real_rebuild(db_, user_id)

        monkeypatch.setattr(mem, "rebuild_user_memory", slow_rebuild)

        async def run():
            await record_conversation_event(db, user_id=uid, type="tone_selected", payload={"tone": "Funny"})
            task = mem._REBUILD_STATE[uid]["task"]
            await asyncio.wait_for(started.wait(), timeout=2)

            await mem.forget_user(uid)
            # The replay finished its writes before forget_user returned, so
            # the wipe that follows is the last word.
            assert task.done()
            await self._wipe(db, uid)
            await asyncio.sleep(0.3)
            assert await self._derived_rows(db, uid) == 0

        _run(run())

    def test_late_event_from_an_in_flight_request_is_dropped(self):
        db, uid = MemDb(), "rebuild-late-event"

        async def run():
            await mem.forget_user(uid)
            event = await record_conversation_event(
                db, user_id=uid, type="reply_generated", payload={"surface": "reply"}
            )
            assert event is None
            mem.schedule_rebuild(db, uid)
            await asyncio.sleep(0.3)
            assert uid not in mem._REBUILD_STATE
            assert await db.conversation_events.count_documents({"user_id": uid}) == 0
            assert await self._derived_rows(db, uid) == 0

        _run(run())

    def test_route_shuts_the_pipeline_down_for_the_deleted_user(self, client, raw):
        user_id, headers = _signup(client)
        other_id, _other_headers = _signup(client, OTHER_EMAIL, "Rohan")
        assert _delete(client, headers).status_code == 200

        async def late_events():
            gone = await record_conversation_event(
                srv.db, user_id=user_id, type="reply_generated", payload={}
            )
            kept = await record_conversation_event(
                srv.db, user_id=other_id, type="tone_selected", payload={"tone": "Funny"}
            )
            return gone, kept

        gone, kept = _run(late_events())
        assert gone is None
        assert kept is not None and kept["user_id"] == other_id
        assert all(d.get("user_id") != user_id for d in raw.conversation_events.docs)


# ---- account deleted while a request is waiting on the model -------------------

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

# route name -> (the srv attribute holding the model call, what it returns,
#                how to call the route, the collection its row lands in)
_LLM_ROUTES = {
    "generate-replies": (
        "generate_replies",
        {"replies": ["r1", "r2", "r3"], "tone_notes": "playful"},
        lambda c, h: c.post(
            "/api/generate-replies",
            data={"platform": "instagram", "vibe": "Playful", "language": "Hinglish",
                  "manual_text": "her: kya plan hai?"},
            headers=h,
        ),
        "generations",
    ),
    "ask-lovli": (
        "ask_lovli",
        "Text her tomorrow.",
        lambda c, h: c.post("/api/ask-lovli", json={"message": "should I text her?"}, headers=h),
        "ask_threads",
    ),
    "decode": (
        "decode_situation",
        _DECODE_RESULT,
        lambda c, h: c.post("/api/decode", data={"manual_text": "her: maybe later"}, headers=h),
        "generations",
    ),
    "feature": (
        "generate_feature",
        _FEATURE_RESULT,
        lambda c, h: c.post(
            "/api/feature",
            data={"feature_id": "red_flag_check", "manual_text": "she replied a day late"},
            headers=h,
        ),
        "generations",
    ),
}


@pytest.mark.parametrize("route", sorted(_LLM_ROUTES))
class TestDeletedMidRequest:
    """A request checks its account once, then waits seconds on the model.
    Whatever it writes afterwards must not land under a deleted account."""

    @staticmethod
    def _fake_model(monkeypatch, route, before_return=None):
        attr, result, _call, _collection = _LLM_ROUTES[route]
        calls = []

        async def fake(*args, **kwargs):
            calls.append(1)
            if before_return is not None:
                await before_return()
            return result

        monkeypatch.setattr(srv, attr, fake)
        return calls

    def test_control_the_route_writes_its_row_for_a_live_account(
        self, route, client, raw, monkeypatch
    ):
        """Proves the fakes below reach the write, so a 401 is not a shortcut."""
        user_id, headers = _signup(client)
        calls = self._fake_model(monkeypatch, route)
        _attr, _result, call, collection = _LLM_ROUTES[route]

        r = call(client, headers)
        assert r.status_code == 200, r.text
        assert calls == [1]
        assert len([d for d in raw[collection].docs if d.get("user_id") == user_id]) == 1

    def test_account_deleted_while_the_model_is_thinking(
        self, route, client, raw, monkeypatch
    ):
        user_id, headers = _signup(client)
        other_id, other_headers = _signup(client, OTHER_EMAIL, "Rohan")

        async def delete_the_account():
            assert await srv.delete_account(user_id=user_id) == {"ok": True}

        calls = self._fake_model(monkeypatch, route, before_return=delete_the_account)
        _attr, _result, call, collection = _LLM_ROUTES[route]

        r = call(client, headers)
        assert calls == [1], "the request must get as far as the model call"
        assert r.status_code == 401
        assert _rows_for(raw, user_id, EMAIL) == {name: 0 for name in ACCOUNT_COLLECTIONS}

        # The guard is per account: the other user's request still writes.
        self._fake_model(monkeypatch, route)
        assert call(client, other_headers).status_code == 200
        assert len([d for d in raw[collection].docs if d.get("user_id") == other_id]) == 1

    def test_account_deleted_while_the_write_itself_is_in_flight(
        self, route, client, raw, monkeypatch
    ):
        """The deletion's wipe runs first and the row lands after it."""
        user_id, headers = _signup(client)
        self._fake_model(monkeypatch, route)
        _attr, _result, call, collection = _LLM_ROUTES[route]
        method = "insert_one" if collection == "generations" else "update_one"
        real_write = getattr(raw[collection], method)
        landed = []

        async def write_after_the_wipe(*args, **kwargs):
            await srv.delete_account(user_id=user_id)
            landed.append(1)
            return await real_write(*args, **kwargs)

        monkeypatch.setattr(raw[collection], method, write_after_the_wipe)

        r = call(client, headers)
        assert landed == [1], "the row must really have been written after the wipe"
        assert r.status_code == 401
        assert _rows_for(raw, user_id, EMAIL) == {name: 0 for name in ACCOUNT_COLLECTIONS}
