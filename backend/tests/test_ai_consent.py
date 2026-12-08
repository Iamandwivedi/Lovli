"""The account records whether the user agreed to send what they share to Anthropic.

App Store guideline 5.1.2(i): explicit permission before personal data goes to
a third party AI. The app asks; the account holds the answer and the time it
was given. The server only refuses a model route when AI_CONSENT_REQUIRED is
turned on, and it is off by default, because an older build cannot ask.

Offline: stub db, fake model, real JWTs.
"""
from __future__ import annotations

from datetime import datetime

import pytest
from fastapi.testclient import TestClient

import server as srv
from db.guards import tenant_guarded
from engine import memory as mem
from engine.memory_context import clear_memory_context_cache
from tests._memstub import MemDb

CHAT = "her: free this saturday?\nme: maybe"


@pytest.fixture()
def calls(monkeypatch):
    """Which model functions ran."""
    seen: list[str] = []
    monkeypatch.setenv("DB_TENANT_GUARD", "enforce")
    monkeypatch.setattr(srv, "db", tenant_guarded(MemDb()))
    monkeypatch.setattr(mem, "schedule_rebuild", lambda *a, **k: None)
    monkeypatch.setattr(mem, "_FORGOTTEN_USERS", set())
    monkeypatch.delenv("AI_CONSENT_REQUIRED", raising=False)
    clear_memory_context_cache()

    async def replies(*args, **kwargs):
        seen.append("replies")
        return {"replies": ["r1", "r2", "r3"], "tone_notes": "playful"}

    async def ask(*args, **kwargs):
        seen.append("ask")
        return "Text her tomorrow."

    async def decode(*args, **kwargs):
        seen.append("decode")
        return {
            "vibe_label": "Mixed signals",
            "vibe_headline": "She is interested but careful.",
            "positive_signs": ["She asked first."],
            "watch_outs": [],
            "whats_really_going_on": "She is testing the water.",
            "next_move": {"wingman": "Say yes.", "likely_outcome": "A plan."},
        }

    async def feature(*args, **kwargs):
        seen.append("feature")
        return {
            "verdict": "All clear, no red flags.",
            "points": [{"tone": "positive", "text": "She asked first."}],
            "actions": ["Say yes."],
            "replies": [],
        }

    monkeypatch.setattr(srv, "generate_replies", replies)
    monkeypatch.setattr(srv, "ask_lovli", ask)
    monkeypatch.setattr(srv, "decode_situation", decode)
    monkeypatch.setattr(srv, "generate_feature", feature)
    return seen


@pytest.fixture()
def client(calls):
    return TestClient(srv.app)


@pytest.fixture()
def auth(client):
    r = client.post(
        "/api/auth/signup",
        json={"name": "Priya", "email": "priya@example.com", "password": "a-test-password"},
    )
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


ROUTES = {
    "replies": lambda c, h: c.post(
        "/api/generate-replies",
        data={"platform": "whatsapp", "vibe": "Playful", "manual_text": CHAT},
        headers=h,
    ),
    "ask": lambda c, h: c.post("/api/ask-lovli", json={"message": "should I say yes?"}, headers=h),
    "decode": lambda c, h: c.post("/api/decode", data={"manual_text": CHAT}, headers=h),
    "feature": lambda c, h: c.post(
        "/api/feature", data={"feature_id": "red_flag_check", "manual_text": CHAT}, headers=h
    ),
}
ALL = sorted(ROUTES)


def _prefs(client, auth) -> dict:
    r = client.get("/api/preferences", headers=auth)
    assert r.status_code == 200, r.text
    return r.json()


def _answer(client, auth, value: bool) -> dict:
    r = client.patch("/api/preferences", json={"ai_consent": value}, headers=auth)
    assert r.status_code == 200, r.text
    return r.json()


class TestTheAnswerOnTheAccount:
    def test_a_new_account_has_no_answer(self, client, auth):
        prefs = _prefs(client, auth)
        assert prefs["ai_consent"] is None
        assert prefs["ai_consent_at"] is None

    def test_agreeing_is_stored_with_the_time(self, client, auth):
        before = datetime.now().astimezone()
        prefs = _answer(client, auth, True)
        assert prefs["ai_consent"] is True
        at = datetime.fromisoformat(prefs["ai_consent_at"])
        assert abs((at - before).total_seconds()) < 60
        assert _prefs(client, auth)["ai_consent"] is True

    def test_not_now_is_stored_as_an_answer_too(self, client, auth):
        """False is not dropped as "no change": it is how the app knows the
        question was put and need not be put again at the next launch."""
        prefs = _answer(client, auth, False)
        assert prefs["ai_consent"] is False
        assert prefs["ai_consent_at"] is not None

    def test_the_same_answer_again_keeps_the_first_time(self, client, auth):
        first = _answer(client, auth, True)["ai_consent_at"]
        again = _answer(client, auth, True)["ai_consent_at"]
        assert again == first

    def test_changing_the_answer_moves_the_time(self, client, auth, monkeypatch):
        first = _answer(client, auth, True)["ai_consent_at"]
        withdrawn = _answer(client, auth, False)
        assert withdrawn["ai_consent"] is False
        assert withdrawn["ai_consent_at"] >= first
        back = _answer(client, auth, True)
        assert back["ai_consent"] is True
        assert back["ai_consent_at"] >= withdrawn["ai_consent_at"]

    def test_the_client_cannot_set_the_time(self, client, auth):
        r = client.patch(
            "/api/preferences",
            json={"ai_consent": True, "ai_consent_at": "2001-01-01T00:00:00+00:00"},
            headers=auth,
        )
        assert r.status_code == 200
        assert not r.json()["ai_consent_at"].startswith("2001")

    def test_another_preference_does_not_touch_it(self, client, auth):
        first = _answer(client, auth, True)["ai_consent_at"]
        client.patch("/api/preferences", json={"notif_checkin": True}, headers=auth)
        prefs = _prefs(client, auth)
        assert prefs["ai_consent"] is True and prefs["ai_consent_at"] == first

    def test_bootstrap_carries_it_to_a_new_phone(self, client, auth):
        _answer(client, auth, True)
        r = client.get("/api/bootstrap", headers=auth)
        assert r.status_code == 200, r.text
        assert r.json()["preferences"]["ai_consent"] is True


@pytest.mark.parametrize("name", ALL)
class TestTheFlagIsOffByDefault:
    def test_no_answer_is_not_refused(self, name, client, auth, calls):
        assert ROUTES[name](client, auth).status_code == 200
        assert calls == [name]

    def test_not_now_is_not_refused_either(self, name, client, auth, calls):
        _answer(client, auth, False)
        assert ROUTES[name](client, auth).status_code == 200

    @pytest.mark.parametrize("value", ["", "false", "0", "no", "off"])
    def test_only_the_word_true_turns_it_on(self, name, value, client, auth, monkeypatch):
        monkeypatch.setenv("AI_CONSENT_REQUIRED", value)
        assert ROUTES[name](client, auth).status_code == 200


@pytest.mark.parametrize("name", ALL)
class TestWithTheFlagOn:
    @pytest.fixture(autouse=True)
    def _on(self, monkeypatch, calls):
        monkeypatch.setenv("AI_CONSENT_REQUIRED", "true")

    def test_no_answer_is_refused_before_the_model_runs(self, name, client, auth, calls):
        r = ROUTES[name](client, auth)
        assert r.status_code == 403
        assert r.json() == {"detail": "ai_consent_required"}
        assert calls == []

    def test_not_now_is_refused(self, name, client, auth, calls):
        _answer(client, auth, False)
        assert ROUTES[name](client, auth).status_code == 403
        assert calls == []

    def test_a_refusal_counts_nothing(self, name, client, auth):
        ROUTES[name](client, auth)
        usage = client.get("/api/usage", headers=auth).json()
        assert usage["daily_generation_count"] == 0

    def test_agreeing_lets_it_through(self, name, client, auth, calls):
        _answer(client, auth, True)
        assert ROUTES[name](client, auth).status_code == 200
        assert calls == [name]

    def test_withdrawing_stops_it_again(self, name, client, auth, calls):
        _answer(client, auth, True)
        _answer(client, auth, False)
        assert ROUTES[name](client, auth).status_code == 403
        assert calls == []

    def test_it_is_checked_before_the_input(self, name, client, auth):
        """An account that has not agreed learns that first, not that its
        request was malformed."""
        bad = {
            "replies": lambda: client.post("/api/generate-replies", data={"platform": "x", "vibe": "y"}, headers=auth),
            "ask": lambda: client.post("/api/ask-lovli", json={"message": ""}, headers=auth),
            "decode": lambda: client.post("/api/decode", data={}, headers=auth),
            "feature": lambda: client.post("/api/feature", data={"feature_id": "nope"}, headers=auth),
        }[name]()
        assert bad.status_code == 403


class TestOtherRoutesNeverNeedIt:
    def test_people_usage_and_preferences_work_without_an_answer(self, client, auth, monkeypatch):
        monkeypatch.setenv("AI_CONSENT_REQUIRED", "true")
        assert client.get("/api/usage", headers=auth).status_code == 200
        assert client.get("/api/memory-cards", headers=auth).status_code == 200
        assert client.get("/api/bootstrap", headers=auth).status_code == 200
        assert client.patch("/api/preferences", json={"ai_consent": True}, headers=auth).status_code == 200
