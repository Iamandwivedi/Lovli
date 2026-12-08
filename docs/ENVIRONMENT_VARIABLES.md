# Environment Variables — Canonical List

Real values live ONLY in Railway / Vercel / local `.env` files. The committed `.env.example` files mirror this doc.

## Backend (Railway → service → Variables tab)

Minimum required (13):

| Variable | Example | Notes |
|---|---|---|
| `MONGO_URL` | `mongodb+srv://lovli_app:<PASSWORD>@cluster0.<cluster-id>.mongodb.net/lovli?retryWrites=true&w=majority` | Atlas connection string. `/lovli` is the db name, inserted before `?`. URL-encode special chars in password. |
| `DB_NAME` | `lovli` | |
| `JWT_SECRET` | 64-char hex | Generate: `openssl rand -hex 32`. Rotating logs everyone out. |
| `ADMIN_KEY` | 64-char hex | Generate: `openssl rand -hex 32`. Used as `X-Admin-Key` header for `/api/admin/*`. |
| `ANTHROPIC_API_KEY` | `sk-ant-api03-xxxxx` | From https://console.anthropic.com/settings/keys |
| `GOOGLE_CLIENT_ID` | `xxxxx.apps.googleusercontent.com` | From Google Cloud Console |
| `GOOGLE_CLIENT_SECRET` | `GOCSPX-xxxxx` | From Google Cloud Console |
| `GOOGLE_ALLOWED_REDIRECT_URIS` | `https://app.lovli.in/auth,https://lovli.in/auth` | **Frontend** URLs only. Must EXACTLY match Google Console list. |
| `GOOGLE_IOS_CLIENT_ID` | `xxxxx.apps.googleusercontent.com` | iOS OAuth client (bundle `in.lovli.app`). Public ID, not a secret. Accepted as an id_token audience by `/api/auth/google/token` alongside `GOOGLE_CLIENT_ID`. Optional. |
| `CORS_ORIGINS` | `https://app.lovli.in,https://lovli.in` | Comma-separated frontend origins. |
| `ALLOW_TEST_LOGIN` | `false` | NEVER `true` in production. |
| `RESEND_API_KEY` | `re_xxxxx` | Transactional email (password reset) via Resend. Required in production (the server refuses to boot without it there). Leave empty locally and reset codes are printed to the server log instead. |
| `PYTHONUNBUFFERED` | `1` | For real-time Railway logs. |

Optional (defaults in code, set only if you need to override):

| Variable | Default behavior | Notes |
|---|---|---|
| `JWT_ALGORITHM` | `HS256` | |
| `JWT_EXPIRE_MINUTES` | `10080` (7 days) | |
| `LLM_PROVIDER` | not read | Removed. Anthropic is the only provider, so there is nothing to choose. A value left in a deployment is ignored. |
| `CLAUDE_MODEL` | `claude-sonnet-5-5` | The Claude model used for every generation. Leave unset in normal operation. See the CLAUDE_MODEL section below. |
| `CLAUDE_EFFORT` | `medium` | How hard the model works on each answer: `low`, `medium` or `high`. Leave unset in normal operation. See the CLAUDE_EFFORT section below. |
| `LLM_BUDGET_SECONDS` | `45` | Seconds one request may spend waiting on the model, in total, before it answers 503. Leave unset in normal operation. See the LLM_BUDGET_SECONDS section below. |
| `EMERGENT_LLM_KEY` | not read | Removed with the Emergent fallback. A value left in a deployment is ignored; delete it. |
| `AI_CONSENT_REQUIRED` | `false` (off) | Set `true` to make the four model routes (`/generate-replies`, `/ask-lovli`, `/decode`, `/feature`) answer `403 {"detail": "ai_consent_required"}` for an account whose `user_preferences.ai_consent` is not `true`. While it is off the server only records the answer and the app holds requests back. Turn it on only once every app build in use shows the consent screen, because an older build cannot ask and its users would only see an error. Read per request, so the flip needs no deploy. |
| `ENVIRONMENT` | `production` | |
| `EMAIL_FROM` | `Lovli <hello@lovli.in>` | Sender for transactional email (password reset). The domain must be verified in Resend. |
| `MEMORY_ENGINE_ENABLED` | `false` (off) | PR-M5 read-side gate for the memory engine: set `true` to turn ON personalized prompts, reply reranking, and `memory_used` response fields. Event capture + learning run regardless (dark). Flip on Railway without a deploy. |
| `DB_TENANT_GUARD` | `enforce` | Per-user isolation enforcement (`backend/db/guards.py`). `enforce` raises on any query that touches a user-owned collection without a `user_id` filter; `warn` logs instead; `off` disables. **Production must stay `enforce`.** |
| `MONGO_MAX_POOL_SIZE` | `100` | Mongo connection pool ceiling. Requests are I/O-bound, so this is the real concurrency limit. Atlas M10 allows 1500 total across instances. |
| `MONGO_MIN_POOL_SIZE` | `0` | Warm connections kept open. |
| `MONGO_SERVER_SELECTION_TIMEOUT_MS` | `10000` | How long a request waits for a reachable node before failing. |
| `WEB_CONCURRENCY` | `1` | Uvicorn workers. Keep at 1 while the memory-context cache is in-process — see `docs/DATABASE.md` §4. |
| `EVENT_RETENTION_DAYS` | unset (keep forever) | When set, behavioural events get an `expires_at` date and age out via a TTL index. Derived memory survives. |

### CLAUDE_MODEL

Which Claude model the backend calls for replies, Ask Lovli, decode and the feature tools.

- **Unset (recommended):** the backend uses `DEFAULT_CLAUDE_MODEL` in `backend/llm_service.py`, currently `claude-sonnet-5-5`. That constant is the only place a model id is written in the code.
- **Set:** the value overrides the code default for every call. Use the exact id from Anthropic's models list, for example `claude-sonnet-5-5`.
- **An override outlives a code change.** If `CLAUDE_MODEL` is set on Railway, changing the constant does nothing. Check the Railway Variables tab before assuming a deploy changed the model.
- **Retired models fail every call.** Anthropic retires old models on published dates. `claude-sonnet-4-5-20250929`, the previous default, was retired on 30 Nov 2026. A retired id makes every generation fail, which the app shows as "couldn't reply right now". The fix is to change the constant or this variable to a current id.
- **Changing it is a behaviour change, not only a rename.** Newer models can differ in speed, cost and how much of `max_tokens` they spend on thinking before the visible answer. Run a few real generations after any change.

### CLAUDE_EFFORT

How much work the model puts into each answer on the direct Anthropic path. Sent as `output_config.effort` on all four calls (replies, Ask Lovli, decode, feature tools).

- **Unset (recommended):** `medium`, from `DEFAULT_CLAUDE_EFFORT` in `backend/llm_service.py`.
- **Allowed values:** `low`, `medium`, `high`. Case and surrounding spaces are ignored.
- **`xhigh` and `max` are not allowed here.** Lovli turns the model's up-front thinking off (`thinking: {"type": "between_tools"}`), and the API answers `xhigh` or `max` with a 400 in that mode. Any value outside the three allowed ones is ignored with a warning in the log, and `medium` is used.
- **What it trades:** higher effort can give a more careful answer, and costs more output tokens and more seconds. Lower effort is faster and cheaper.

Related settings that are fixed in code, not env vars:

| Call | `max_tokens` |
|---|---|
| Replies | 3000 |
| Ask Lovli | 1500 |
| Decode | 2500 |
| Feature tools | 2500 |

A reply that reaches its limit is cut off part way. The backend treats that as a failure, not as a short answer: it raises an error whose text contains `stop_reason=max_tokens`, and the user sees the normal "try again" message. Search the Railway log for `stop_reason=max_tokens` to find these. Every direct call also logs one line with the model, effort, stop reason, token counts and seconds. That line never contains chat or reply text.

`thinking: {"type": "between_tools"}` is only sent when the model is Claude Sonnet 5.5. No other model accepts it, so with a different `CLAUDE_MODEL` the parameter is left out and that model runs with its own default thinking.

### LLM_BUDGET_SECONDS

How long one request may wait on the model, in seconds, before the backend gives up and answers 503.

- **Unset (recommended):** `45`, from `DEFAULT_LLM_BUDGET_SECONDS` in `backend/llm_service.py`. That constant is the only place the number is written.
- **Why 45:** the mobile app stops waiting for a request after 60 seconds (`timeout: 60000` in `mobile/src/api/client.ts`). The budget has to end before that, with room left for the database and the network, so the app is still listening when the "try again" answer comes back.
- **What it covers:** the whole model step of one request, as one total. The first call, the SDK's retry after a fast failure, and the stricter second call when the first answer is not valid JSON all share it. A second call gets only what the first one left.
- **What happens when it runs out:** the route answers its usual 503 ("Lovli couldn't generate replies right now. Try again." and the equivalents on the other three routes). Nothing is stored and the daily count does not change. The log line contains `timed out` and `LLM_BUDGET_SECONDS`.
- **Allowed values:** any positive number, decimals included. Anything else is ignored with a warning in the log, and `45` is used.
- **Keep it below 60.** With a higher value the app gives up first. The backend then throws the late result away (see "Abandoned requests" in `docs/API_CONTRACT.md`), so nothing is counted, but the model call is still paid for and the user waited for nothing.
- **It moves with the client timeout.** If the app's 60 seconds ever changes, change this with it.

Before this existed the direct Anthropic call ran on the SDK defaults: up to 10 minutes per try, three tries.

Related settings that are fixed in code, not env vars:

| Setting | Value | Constant in `backend/llm_service.py` |
|---|---|---|
| SDK retries per direct call | 1 (the SDK default is 2) | `ANTHROPIC_MAX_RETRIES` |
| Connect timeout | 5 seconds | `ANTHROPIC_CONNECT_TIMEOUT_SECONDS` |

One retry is kept because an overloaded or dropped request fails within a second and usually works the second time. The budget is what limits the time, not the retry count.

To check a model or effort change against the real API, run `cd backend && ANTHROPIC_API_KEY=... python -m scripts.smoke_llm`. It makes four real requests straight to Anthropic, one per call, and prints the stop reason, tokens and seconds for each. It never calls `api.lovli.in`.

## Frontend (Vercel → Project → Settings → Environment Variables)

| Variable | Example | Notes |
|---|---|---|
| `REACT_APP_BACKEND_URL` | `https://api.lovli.in` | No trailing slash. Frontend code appends `/api/...` paths. During Railway → before DNS, set to `https://lovli-backend-production-xxxx.up.railway.app`. |

## Mobile (Expo `.env`)

| Variable | Example | Notes |
|---|---|---|
| `EXPO_PUBLIC_BACKEND_URL` | `https://api.lovli.in` | Must be prefixed `EXPO_PUBLIC_` to be reachable from JS. No trailing slash. |
| `EXPO_PUBLIC_DEBUG` | `false` | Optional, gates verbose logs. |
| `EXPO_PUBLIC_POSTHOG_KEY` | `phc_xxxxx` | Analytics. See the Analytics section below. Empty turns analytics off. |
| `EXPO_PUBLIC_POSTHOG_HOST` | `https://eu.i.posthog.com` | Analytics. Must match the region of the PostHog project. Empty turns analytics off. |
| `EXPO_PUBLIC_ANALYTICS_DEBUG` | `false` | Development builds send nothing unless this is `true`. |

### Analytics

The mobile app sends product analytics to PostHog through one module, `mobile/src/lib/analytics.ts`. Screens never import the SDK directly.

| Variable | Value | Notes |
|---|---|---|
| `EXPO_PUBLIC_POSTHOG_KEY` | the project key, starts with `phc_` | A public identifier, like an OAuth client ID, not a secret. It lives in `mobile/.env` for local builds and in every profile of `mobile/eas.json` for EAS builds. |
| `EXPO_PUBLIC_POSTHOG_HOST` | `https://eu.i.posthog.com` or `https://us.i.posthog.com` | The region the project was created in. A key sent to the wrong region is silently dropped, so the app refuses to guess. The Lovli project is on the US cloud. |

Analytics is a silent no-op when either variable is empty. It is also a no-op in development builds unless `EXPO_PUBLIC_ANALYTICS_DEBUG=true`, so working on the app does not pollute the data. A build made before the analytics packages were added still boots: the SDK is loaded lazily and a missing native module turns analytics off instead of crashing.

Privacy rules. These are fixed, because the brand promise is that chats stay private:

- Session replay is off. Touch, text and screen autocapture are off.
- Never sent: chat text, screenshot content, reply text, a person's name, memory facts, the user's name, the user's email.
- `identify` uses the Lovli user id only. The one person property is `plan`.
- Event properties are enums, booleans and small counts only. The module's types enforce this and a runtime filter drops anything else.
- Screen names come from the route template (for example `memory/[id]`), never from a path that contains an id.
- The deep link that opened the app is stripped from PostHog's built in "Application Opened" event.
- GeoIP lookup is off (`disableGeoip`), so PostHog does not turn the request's IP address into a city or country.
- Install and open events are PostHog's own app lifecycle events. There is no custom app opened event.

Events: `signup_completed`, `login_completed`, `onboarding_completed`, `sample_flow_viewed`, `reply_generated`, `reply_generation_failed`, `reply_copied`, `limit_reached`, `paywall_viewed`, `waitlist_joined`, `ask_lovli_message_sent`, `decode_run`, `feature_run`, `memory_card_created`, `account_deleted`. Their exact properties are the `EventProps` type in `analytics.ts`.

## Variables that must NEVER appear in frontend or mobile bundles

`MONGO_URL`, `JWT_SECRET`, `ADMIN_KEY`, `ANTHROPIC_API_KEY`, `GOOGLE_CLIENT_SECRET`, `EMERGENT_LLM_KEY`, `RESEND_API_KEY`. Anthropic / Mongo / admin calls go through the backend.

## Rotation

If any secret leaks (chat, screenshot, logs):
1. Anthropic key → https://console.anthropic.com/settings/keys → delete + recreate.
2. Mongo password → Atlas → Database Access → edit user → autogenerate.
3. Google client secret → Google Console → Credentials → Add Secret → delete old.
4. `JWT_SECRET` / `ADMIN_KEY` → `openssl rand -hex 32` and update in Railway. Rotating JWT logs everyone out (intentional).
