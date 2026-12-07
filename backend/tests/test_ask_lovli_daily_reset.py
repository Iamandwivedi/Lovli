"""/ask-lovli and the other generation routes must agree on what day it is.

The daily count is zeroed whenever a request's date differs from the stored
one. Replies, decode, the feature tools, /usage and /bootstrap use the phone's
local date. /ask-lovli used the UTC date. From local midnight until 05:30 in
India those are two different dates, so an Ask Lovli call and a Reply call
each wiped the count the other had just set, and the free limit never came.

Offline: stub db, fake model, real JWTs. The server's clock is frozen so the
two dates are known.
"""
from __future__ import annotations

from datetime import datetime, timezone

import pytest
from fastapi.testclient import TestClient

import server as srv
from db.guards import tenant_guarded
from engine import memory as mem
from engine.memory_context import clear_memory_context_cache
from tests._memstub import MemDb

# 02:00 on 7 Dec in India is still 20:30 on 6 Dec in UTC.
INDIA_2AM = datetime(2026, 12, 6, 20, 30, tzinfo=timezone.utc)
PHONE_DATE = "2026-12-07"
UTC_DATE = "2026-12-06"


class _FrozenMeta(type(datetime)):
    def __instancecheck__(cls, obj):
        return isinstance(obj, datetime)


def _frozen_at(moment: datetime):
    class Frozen(datetime, metaclass=_FrozenMeta):
        @classmethod
        def now(cls, tz=None):
            return moment.astimezone(tz) if tz else moment.replace(tzinfo=None)

    return Frozen


@pytest.fixture()
def raw(monkeypatch):
    stub = MemDb()
    monkeypatch.setenv("DB_TENANT_GUARD", "enforce")
    monkeypatch.setattr(srv, "db", tenant_guarded(stub))
    monkeypatch.setattr(mem, "schedule_rebuild", lambda *a, **k: None)
    monkeypatch.setattr(mem, "_FORGOTTEN_USERS", set())
    clear_memory_context_cache()

    async def replies(*args, **kwargs):
        return {"replies": ["r1", "r2", "r3"], "tone_notes": "playful"}

    async def ask(*args, **kwargs):
        return "Text her tomorrow."

    monkeypatch.setattr(srv, "generate_replies", replies)
    monkeypatch.setattr(srv, "ask_lovli", ask)
    monkeypatch.setattr(srv, "datetime", _frozen_at(INDIA_2AM))
    return stub


@pytest.fixture()
def client(raw):
    return TestClient(srv.app)


@pytest.fixture()
def account(client):
    r = client.post(
        "/api/auth/signup",
        json={"name": "Priya", "email": "priya@example.com", "password": "a-test-password"},
    )
    assert r.status_code == 200, r.text
    body = r.json()
    return body["user"]["id"], {"Authorization": f"Bearer {body['access_token']}"}


def _user(raw, user_id) -> dict:
    return next(u for u in raw.users.docs if u["id"] == user_id)


def _reply(client, headers, date=PHONE_DATE):
    return client.post(
        "/api/generate-replies",
        data={"platform": "instagram", "vibe": "Playful", "language": "Hinglish",
              "manual_text": "her: kya plan hai?", "client_local_date": date},
        headers=headers,
    )


def _ask(client, headers, **extra):
    """What the current app builds send: no date, unless `extra` adds one."""
    return client.post(
        "/api/ask-lovli", json={"message": "should I text her?", **extra}, headers=headers
    )


def _usage(client, headers, date=PHONE_DATE) -> int:
    r = client.get("/api/usage", params={"client_local_date": date}, headers=headers)
    assert r.status_code == 200, r.text
    return r.json()["daily_generation_count"]


class TestAskWithoutADate:
    """Current app builds. They send no date to /ask-lovli."""

    def test_ask_does_not_wipe_what_a_reply_just_counted(self, client, raw, account):
        user_id, headers = account
        assert _reply(client, headers).status_code == 200
        assert _usage(client, headers) == 1

        assert _ask(client, headers).status_code == 200

        assert _usage(client, headers) == 2
        assert _user(raw, user_id)["last_generation_reset_date"] == PHONE_DATE

    def test_a_reply_does_not_wipe_what_ask_just_counted(self, client, raw, account):
        _user_id, headers = account
        assert _reply(client, headers).status_code == 200
        assert _ask(client, headers).status_code == 200
        assert _reply(client, headers).status_code == 200

        assert _usage(client, headers) == 3

    def test_alternating_ask_and_reply_still_stops_at_the_limit(self, client, raw, account):
        """The reported bug: this loop never saw a 429."""
        _user_id, headers = account
        # As in the app: /bootstrap and /usage carry the phone's date at launch,
        # before anything can be asked.
        assert _usage(client, headers) == 0
        statuses = []
        for _ in range(srv.DAILY_LIMIT_FREE):
            statuses.append(_ask(client, headers).status_code)
            statuses.append(_reply(client, headers).status_code)

        assert statuses.count(200) == srv.DAILY_LIMIT_FREE
        assert statuses[: srv.DAILY_LIMIT_FREE] == [200] * srv.DAILY_LIMIT_FREE
        assert set(statuses[srv.DAILY_LIMIT_FREE:]) == {429}

    def test_at_the_limit_ask_is_refused(self, client, raw, account):
        user_id, headers = account
        _user(raw, user_id).update(
            daily_generation_count=srv.DAILY_LIMIT_FREE, last_generation_reset_date=PHONE_DATE
        )

        r = _ask(client, headers)

        assert r.status_code == 429
        assert r.json() == {"detail": "Daily generation limit reached."}
        assert _user(raw, user_id)["daily_generation_count"] == srv.DAILY_LIMIT_FREE

    def test_response_shape_is_unchanged(self, client, account):
        _user_id, headers = account
        assert _ask(client, headers).json() == {"reply": "Text her tomorrow."}

    def test_a_date_that_is_not_a_date_is_treated_as_absent(self, client, raw, account):
        user_id, headers = account
        assert _reply(client, headers).status_code == 200

        assert _ask(client, headers, client_local_date="tomorrow").status_code == 200
        assert _ask(client, headers, client_local_date=None).status_code == 200

        assert _user(raw, user_id)["daily_generation_count"] == 3
        assert _user(raw, user_id)["last_generation_reset_date"] == PHONE_DATE


class TestAskWithoutADateOnALaterDay:
    """With no date from the phone, the server cannot know the phone's day.
    It starts a new day only once that day has begun everywhere on Earth
    (the date at UTC-12), which no phone's own date can be behind. Until then
    it keeps the stored date. A current build that only ever opens Ask Lovli
    is therefore never stuck on an old day's count for good."""

    def test_two_days_later_is_a_new_day_whatever_the_time_zone(self, client, raw, account):
        user_id, headers = account
        _user(raw, user_id).update(
            daily_generation_count=srv.DAILY_LIMIT_FREE, last_generation_reset_date="2026-12-04"
        )

        assert _ask(client, headers).status_code == 200

        user = _user(raw, user_id)
        assert user["daily_generation_count"] == 1
        # 20:30 UTC on 6 Dec is 08:30 on 6 Dec at UTC-12.
        assert user["last_generation_reset_date"] == "2026-12-06"

    def test_the_date_it_moves_to_is_never_ahead_of_the_phone(self, client, raw, account):
        """So the next dated call from the phone does not see a mismatch that
        an Ask call would then undo. The stored date only ever moves forward."""
        user_id, headers = account
        _user(raw, user_id).update(
            daily_generation_count=4, last_generation_reset_date="2026-12-04"
        )
        assert _ask(client, headers).status_code == 200
        assert _reply(client, headers).status_code == 200  # the phone says 7 Dec
        assert _ask(client, headers).status_code == 200
        assert _reply(client, headers).status_code == 200

        user = _user(raw, user_id)
        assert user["last_generation_reset_date"] == PHONE_DATE
        assert user["daily_generation_count"] == 3, "counted since the phone's 7 Dec began"

    def test_yesterday_may_still_be_today_somewhere_so_it_is_kept(
        self, client, raw, account, monkeypatch
    ):
        # 08:00 UTC on 6 Dec is 20:00 on 5 Dec at UTC-12: 5 Dec is not over everywhere.
        monkeypatch.setattr(
            srv, "datetime", _frozen_at(datetime(2026, 12, 6, 8, 0, tzinfo=timezone.utc))
        )
        user_id, headers = account
        _user(raw, user_id).update(
            daily_generation_count=srv.DAILY_LIMIT_FREE, last_generation_reset_date="2026-12-05"
        )

        assert _ask(client, headers).status_code == 429
        assert _user(raw, user_id)["last_generation_reset_date"] == "2026-12-05"

    def test_first_call_of_a_new_account(self, client, raw, account):
        """Nothing is stored yet, so there is no date to keep. The app never
        gets here (its launch calls carry a date first), but the call must
        still work and still be counted."""
        user_id, headers = account
        assert _user(raw, user_id).get("last_generation_reset_date") is None

        assert _ask(client, headers).status_code == 200

        user = _user(raw, user_id)
        assert user["daily_generation_count"] == 1
        assert user["last_generation_reset_date"] == "2026-12-06"
        # A phone whose own date is 6 Dec keeps that count on its next dated call.
        assert _usage(client, headers, date="2026-12-06") == 1


class TestAskWithTheDate:
    """New builds can send client_local_date, like every other route."""

    def test_same_day_keeps_counting(self, client, raw, account):
        user_id, headers = account
        assert _reply(client, headers).status_code == 200

        assert _ask(client, headers, client_local_date=PHONE_DATE).status_code == 200

        assert _user(raw, user_id)["daily_generation_count"] == 2

    def test_a_new_day_starts_from_zero(self, client, raw, account):
        user_id, headers = account
        _user(raw, user_id).update(
            daily_generation_count=srv.DAILY_LIMIT_FREE, last_generation_reset_date=PHONE_DATE
        )

        assert _ask(client, headers, client_local_date="2026-12-08").status_code == 200

        user = _user(raw, user_id)
        assert user["daily_generation_count"] == 1
        assert user["last_generation_reset_date"] == "2026-12-08"

    def test_alternating_dated_ask_and_reply_stops_at_the_limit(self, client, raw, account):
        _user_id, headers = account
        statuses = []
        for _ in range(srv.DAILY_LIMIT_FREE):
            statuses.append(_ask(client, headers, client_local_date=PHONE_DATE).status_code)
            statuses.append(_reply(client, headers).status_code)

        assert statuses.count(200) == srv.DAILY_LIMIT_FREE


class TestTheOtherRoutesAreUnchanged:
    def test_a_reply_on_a_new_phone_date_still_resets(self, client, raw, account):
        user_id, headers = account
        _user(raw, user_id).update(
            daily_generation_count=srv.DAILY_LIMIT_FREE, last_generation_reset_date=UTC_DATE
        )

        assert _reply(client, headers).status_code == 200

        user = _user(raw, user_id)
        assert user["daily_generation_count"] == 1
        assert user["last_generation_reset_date"] == PHONE_DATE
