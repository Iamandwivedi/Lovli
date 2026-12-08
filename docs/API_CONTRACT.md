# API Contract

All routes are prefixed `/api`. JWT auth via `Authorization: Bearer <token>` header (issued by signup/login or Google exchange). Health routes (`/`, `/health`, `/healthz`) are public, outside the `/api` prefix, and used for K8s probes.

## Auth

| Method | Path | Body | Response | Auth | Notes |
|---|---|---|---|---|---|
| POST | `/api/auth/signup` | `{name, email, password}` | `{token, user}` | none | 422 on validation error returns array `detail`. |
| POST | `/api/auth/login` | `{email, password}` | `{token, user}` | none | |
| POST | `/api/auth/forgot-password` | `{email}` | `{ok: true}` | none | ALWAYS 200 with the same body: unknown email, Google only account, rate limited, or email delivery failure all look identical, so account existence never leaks. For a password account it emails a 6 digit code that works for 15 minutes (max 5 wrong tries, 3 codes per email per hour, at least 60 seconds between codes). A Google only account gets an email saying there is no password to reset. |
| POST | `/api/auth/reset-password` | `{email, code, new_password}` | `{token, user}` | none | `code` is exactly 6 digits, `new_password` follows the signup rule (6 to 128 chars); anything else is a 422. On success the password is replaced and the user is signed in (same shape as `/login`). Every other failure is a 400 with the single detail string `That code is not right or has expired. Request a new one.` The reason is never differentiated. |
| GET | `/api/auth/google/config` | — | `{enabled, client_id, scope}` | none | Public OAuth config. |
| POST | `/api/auth/google/code` | `{code, redirect_uri, state}` | `{token, user}` | none | Exchanges Google auth code (web). |
| POST | `/api/auth/google/token` | `{id_token}` | `{token, user}` | none | Native mobile sign-in. Verifies a Google id_token (audience must be `GOOGLE_CLIENT_ID` or `GOOGLE_IOS_CLIENT_ID`, issuer accounts.google.com, email verified), then runs the same upsert as `/google/code`. 503 when `GOOGLE_CLIENT_ID` is unset, 401 on any verification failure. |
| GET | `/api/auth/me` | — | user object | required | |
| PATCH | `/api/auth/onboarding` | partial preferences | user | required | |
| DELETE | `/api/auth/account` | — | `{ok: true}` | required | Hard delete, not deactivation (App Review 5.1.1(v)). Removes every row the caller owns: people (`memory_cards`), saved results (`generations`), the Ask Lovli thread, preferences, all memory events and derived memory, password reset codes, waitlist rows matching the user id or the email, and finally the user itself. No `memory_reset` event is left behind. The user document is deleted last, so a failure part way through (500) can be retried with the same token. Calling it again after success is a 401. The same email can sign up again afterwards, by password or by Google, as a brand new empty account. |

**Tokens of deleted accounts.** A JWT is only signature checked, so it stays cryptographically valid until it expires (7 days by default) even after its account is deleted. Every route that loads the user, and every route that could create a row (`POST /events`, `DELETE /memory`, `GET`/`PATCH /preferences`, `PUT /ask-thread`, `POST /memory-cards`), answers such a token with `401 {"detail": "Account not found"}`, so clients sign out through their normal 401 path. This was a 404 `User not found` before account deletion existed. `POST /waitlist` stays open and simply does not attach the dead user id. The same 401 is returned by `/generate-replies`, `/ask-lovli`, `/decode` and `/feature` when the account is deleted while the request is still waiting on the model: the result is discarded and nothing is stored.

## Generation

| Method | Path | Body | Response | Auth |
|---|---|---|---|---|
| POST | `/api/generate-replies` | `multipart/form-data` with `platform`, `vibe`, `language`, `client_local_date`, `timezone`, optional `manual_text`, `user_note`, `memory_card_id`, `image` | `{generation_id, replies[], tone_notes, daily_generation_count, daily_limit, plan}` | required |
| POST | `/api/feedback` | `{generation_id, copied_reply_index?, feedback?}` | `{ok: true}` | required |
| GET | `/api/usage?client_local_date=YYYY-MM-DD` | — | `{daily_generation_count, daily_limit, plan}` | required |

### When a generation is counted

These rules cover `/generate-replies`, `/ask-lovli`, `/decode` and `/feature`. No response shape changed with them.

**Counted only on success.** A request uses one of the user's daily replies only when it ends in a `200`. The error responses these routes return on purpose (`400`, `401`, `413`, `429`, `503`) add nothing to `daily_generation_count` and store no result.

**Slow model.** The model step has a total time budget of 45 seconds (`LLM_BUDGET_SECONDS`, see `docs/ENVIRONMENT_VARIABLES.md`), which ends before the app's own 60 second timeout. When it runs out the route answers its usual `503`, exactly as for any other model failure.

**Abandoned requests.** Each of the four routes checks once, straight after the model answers, whether the client is still connected. If it has gone (the app's timeout, or the user cancelling), the result is thrown away: no generation row, no Ask Lovli thread update, no `reply_generated` event, and `daily_generation_count` does not change. Trying again is then counted once, not twice. The server closes such a request with status `499`, which no client ever receives. For this to work a client that cancels has to really close the HTTP request (abort it), not only stop showing the spinner.

One gap remains: if the connection drops after that check, while the result is being stored or is on its way back, the request is counted although the app may never have shown it. Closing that would need a request id that the client repeats on a retry.

## Memory

| Method | Path | Body | Response | Auth |
|---|---|---|---|---|
| GET | `/api/memory-cards` | — | `MemoryCard[]` | required |
| POST | `/api/memory-cards` | full memory object | `MemoryCard` | required |
| PATCH | `/api/memory-cards/{id}` | partial | `MemoryCard` | required |
| DELETE | `/api/memory-cards/{id}` | — | `{ok: true}` | required |

MemoryCard fields (all optional except `nickname`): `id, user_id, nickname, goal, current_situation, relationship_stage, where_met, likes, dislikes, communication_style, inside_jokes, important_dates, best_approach, notes, boundaries, created_at, updated_at`.

## Pro / Waitlist

| Method | Path | Body | Response | Auth |
|---|---|---|---|---|
| POST | `/api/waitlist` | `{email, type: 'pro' \| 'memory' \| 'general', source, payload?}` | `{ok: true}` | optional |

## Settings

| Method | Path | Body | Response | Auth |
|---|---|---|---|---|
| PATCH | `/api/settings` | `{name?, preferred_platform?, language_preference?, timezone?}` | user | required |

## Admin

| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/api/admin/stats` | `X-Admin-Key` header | counts |
| GET | `/api/admin/users` | `X-Admin-Key` header | list |

## Mobile usage notes (for Claude Fable)

- Store JWT in `expo-secure-store`. Attach as `Authorization: Bearer <token>` on every authed request.
- Use multipart for image upload. Image field name: `image`. Accept JPG/PNG/WEBP, max 6MB.
- Daily-limit math is server-side; UI reads `daily_generation_count` + `daily_limit` from `/api/usage` or each generation response.
- Always pass user's local date (`YYYY-MM-DD`) and timezone (IANA) so daily reset works correctly across timezones.
- Errors: on 422, server returns `detail` as an ARRAY of `{type, loc, msg}` objects. Handle both string and array shapes. Web has `extractErrorMessage(err, fallback)` in `frontend/src/lib/api.js` — port that helper.

## POST /api/ask-lovli  (PR-V2-4)

Auth: Bearer JWT required.

One Ask Lovli coach-chat turn. Each message counts against the same daily usage
plumbing as generations (free plan shares `daily_limit`; over limit → `429`
`{"detail": "Daily generation limit reached."}` — same shape clients already handle).

Request (JSON):
```json
{
  "message": "string (required, non-empty)",
  "history": [{ "role": "user" | "lovli", "text": "string" }],
  "person_id": "string | null",
  "client_local_date": "YYYY-MM-DD | null"
}
```
- `history` is capped server-side at the last ~20 turns.
- `person_id` (optional) pulls that memory card into the coach's context.
- `client_local_date` (optional, added December 2026) is the phone's own date, the same value `/generate-replies`, `/decode`, `/feature`, `/usage` and `/bootstrap` take. New builds should send it: it is what tells the server a new day has started. A value that is not `YYYY-MM-DD` is treated as absent, never rejected.
- Without `client_local_date` (every build before the field existed) the server keeps the day already stored for the user by the other routes, so an Ask Lovli call never resets the daily count on its own guess. The one exception: once the stored date is over in every time zone on Earth, a new day has certainly started and the count starts again. Before this, the route used the UTC date, which between local midnight and 05:30 in India is a different date from the phone's, so Ask Lovli and Reply calls kept resetting each other's count.

Response `200`:
```json
{ "reply": "string" }
```

Errors: `400` empty message · `401` bad/missing token · `429` daily limit ·
`503` LLM unavailable.

Persona: warm first-person wingman, Hinglish-aware, short conversational answers,
one good follow-up when useful. HONESTY RULE enforced in the system prompt:
qualitative only — no percentages, no scores, no invented facts.

## POST /api/decode  (PR-V2-5)

Auth: Bearer JWT required. Multipart form (same input contract as /generate-replies).

Fields: `manual_text` (string, optional) · `image` (file, optional — JPG/PNG/WEBP ≤6MB) ·
`feeling` (string, optional) · `memory_card_id` (string, optional) ·
`language` (string, default "Hinglish") · `client_local_date` (optional).
At least one of `manual_text` / `image` is required.

Counts against the same daily usage limit as generations (429 same shape).

Response `200`:
```json
{
  "vibe_label": "Not into it" | "Mixed signals" | "Leaning interested",
  "vibe_headline": "string",
  "positive_signs": ["string"],
  "watch_outs": ["string"],
  "whats_really_going_on": "string",
  "next_move": { "wingman": "string", "likely_outcome": "string" }
}
```
The 3 `vibe_label` values are the ONLY scale values — clamped server-side.
Qualitative only: no numbers, no percentages, no scores.

Errors: `400` no input / bad image · `401` · `413` image too large · `429` daily limit · `503` LLM unavailable.

## MemoryCard additive fields + PATCH  (PR-V2-6)

`MemoryCard` gains OPTIONAL fields (old cards unaffected; absent unless set):
- `stage` (string, e.g. "Talking"), `stage_duration` (string, e.g. "3 weeks"),
  `platform` (string, e.g. "Hinge"), `city` (string, e.g. "Mumbai")
- `timeline`: `[{ "title": str, "date_label": str|null, "detail": str|null, "upcoming": bool }]`
- `facts`: `[{ "text": str, "kind": "like" | "avoid" | "date" }]`

`PATCH /api/memory-cards/{id}` (already present) accepts partial updates incl. the
new fields. GET/POST shapes unchanged — new fields simply appear when set.

Context: when a card is attached (`memory_card_id` / `person_id`), stage/platform/
city/timeline/facts are serialized into the LLM context for generate-replies,
ask-lovli, and decode.

## Feature engine + Recent results  (PR4)

### POST /api/feature
See `/app/docs/FEATURE_API_AND_PROMPTS.md` for the full contract (multipart like
/decode + `feature_id`, optional `text_secondary` / `draft_text`; returns
`{generation_id, feature_id, verdict, points[{text,tone}], actions[], replies[]}`).

### GET /api/recent-results?limit=5  (PR4c)
Auth: Bearer. Last N (≤10) stored feature/decode results, newest first — feeds
the More-tab RECENT strip.
```json
[{ "generation_id": "uuid", "feature_id": "red_flag_check" | "decode" | ...,
   "verdict": "one-line verdict (vibe_headline for decode rows)",
   "created_at": "ISO timestamp" }]
```

### GET /api/generations/{generation_id}  (PR4c)
Auth: Bearer, owner-scoped (404 otherwise). Full stored generation row incl.
`result` (feature shape, or DecodeResponse shape when `feature_id == "decode"`)
and `memory_card_id`. Used for zero-cost read-only restore of a result.

### DELETE /api/generations  (PR4c)
Auth: Bearer. Deletes ALL generation rows for the user → `{"deleted": n}`.
Wired into Settings → "Delete my memories" (wipes the RECENT strip).

## Memory engine  (PR-M1..M7)

Event-sourced learning layer: append-only `conversation_events` → deterministic
reducers → derived memory (`memory_atoms`, `texting_profiles`, `tone_profiles`,
`phrase_rules`). Personalization (prompt style block + reply reranking +
`memory_used` response field) is gated by the backend env
`MEMORY_ENGINE_ENABLED=true`; event capture is always on.

### POST /api/events  (PR-M1)
Auth: Bearer. Records ONE behavioral event. `user_id` always comes from the
token — never the body.

```json
{ "type": "reply_edited", "payload": { "generation_id": "…", "generated_text": "…", "edited_text": "…" },
  "conversation_id": "<memory_card_id or null>", "client_ts": "ISO-8601 or null" }
```

Allowed client types: `reply_copied · reply_edited · reply_rejected ·
reply_rated · tone_selected · phrase_disliked · boundary_added · feedback_chip ·
onboarding_pref · preference_removed`. Server-only types
(`reply_requested/reply_generated/memory_reset`) → `400`. Payload capped at 8KB
→ `422`. Response `200`: `{"id": "evt-uuid", "status": "recorded"}` (empty `id`
when memory is paused — treat as success, never retry).

### GET /api/memory/summary  (PR-M4)
Auth: Bearer. What Lovli has learned, in human words:
```json
{ "is_cold_start": false, "event_count": 41, "paused": false,
  "texting_style": ["You prefer short replies"], "tone_preferences": ["You like safe replies"],
  "phrase_rules": ["You avoid \"hey there\""], "boundaries": [],
  "learned": [{ "id": "atom-uuid", "domain": "style", "key": "message_length.short",
                "label": "Prefers short replies", "confidence": 0.84, "support_count": 17 }] }
```

### DELETE /api/memory  (PR-M4)
Auth: Bearer. Wipes the caller's events + ALL derived memory →
`{"ok": true, "deleted": {…per-collection counts}}`. Wired into Settings →
"Delete my memories" alongside the existing wipes, and into "Your style" →
Reset.

### DELETE /api/memory/preferences/{atom_id}  (PR-M4)
Auth: Bearer, owner-scoped (404 otherwise). Removes ONE learned preference via a
`preference_removed` tombstone event (survives every rebuild) → `{"ok": true}`.

### POST /api/memory/pause  (PR-M4)
Auth: Bearer. `{"paused": true|false}` → pauses/resumes event capture.

### Generation responses (PR-M5, additive)
When `MEMORY_ENGINE_ENABLED=true` AND enough signal is learned,
`/generate-replies`, `/ask-lovli`, `/decode`, and `/feature` responses gain:
```json
"memory_used": { "is_personalized": true, "signals": ["short replies", "light emoji"] }
```
Absent otherwise (`response_model_exclude_none`) — old clients unaffected.
`/generate-replies` additionally reranks the 3 variants against the learned
style: `replies[0]` is the best fit, `reply_labels` move in lockstep, text is
never rewritten.

### Internal (X-Admin-Key)
- `POST /api/internal/memory/rebuild` — `{"user_id": "…"}` or `{"all": true}`;
  replays derived memory from the event log.
- `GET /api/internal/memory/stats` — events by type, users with events,
  personalized-generation count, copy/edit rates, reset count.

## Cloud-backed user state  (PR-DB)

Data that used to live only in device storage now lives on the account, so a
reinstall or a new phone restores the same app. See `docs/DATABASE.md`.

### GET /api/bootstrap
Auth: Bearer. Optional `?client_local_date=YYYY-MM-DD`. **One call that
rehydrates the whole app after sign-in** — replaces the fan-out of `auth/me` +
`memory-cards` + `usage` + `recent-results` + `memory/summary`.

```json
{ "user": { … PublicUser … },
  "preferences": { "user_id": "…", "goal": "Find a relationship",
                   "default_vibe": "Playful", "dating": "Women",
                   "language_preference": "Hinglish", "preferred_platform": "instagram",
                   "notif_reminders": true, "notif_checkin": false,
                   "notif_details": false, "app_lock": false },
  "usage": { "plan": "free", "daily_generation_count": 3, "daily_limit": 10, … },
  "memory_cards": [ … ≤200, newest first … ],
  "recent_results": [ … ≤5 … ],
  "ask_thread": [ { "role": "user", "text": "…" } ],
  "memory_summary": { "signal_count": 41, "style_summary": { … } },
  "server": { "schema_version": 2, "memory_engine_enabled": false } }
```
Every list is capped, so the payload stays small however long the account has
been active.

### GET / PATCH /api/preferences
Auth: Bearer. Created lazily on first read (old accounts heal automatically).
PATCH is partial — only supplied fields are written; `language_preference` and
`preferred_platform` are mirrored onto the user record so existing endpoints stay
consistent. Empty PATCH → `400`.

**Consent to send data to Anthropic** (App Review 5.1.2(i)). `ai_consent` is
`null` until the user answers, `true` once they agree, and `false` when they
answer "Not now" or later turn it off. `PATCH {"ai_consent": true|false}` sets
it. `ai_consent_at` is the server's time of the last change: the client cannot
set it, and sending the same answer again keeps the earlier time. Both fields
come back from `GET /api/preferences` and inside `GET /api/bootstrap`.

The server records the answer and does not act on it unless
`AI_CONSENT_REQUIRED=true`. With that on, `/generate-replies`, `/ask-lovli`,
`/decode` and `/feature` answer `403 {"detail": "ai_consent_required"}` for an
account whose `ai_consent` is not `true`. The check runs first, before the
input is validated, so nothing is read, counted or sent to the model.

### GET / PUT / DELETE /api/ask-thread
Auth: Bearer. `PUT {"turns": [{role, text}]}` replaces the thread (server caps
it at 200 turns, keeping the most recent). The thread is also written
automatically on every `/api/ask-lovli` turn, so it persists without the client
doing anything.

### GET /api/internal/db/health  (X-Admin-Key)
Expected vs actual schema version, tenant-guard mode, per-collection document
counts, and the actual on-disk indexes. Run after every deploy.
