# Claude Code prompt: account deletion and product analytics (2026-12-01)

You are working in the Lovli repo. Read `CLAUDE.md` first and follow it. This prompt was written against `main` at `32f6c3d7`. If the repo disagrees with anything below, the repo wins: say what differed and carry on with the correct version.

## Why

Lovli is about to go to TestFlight and to strangers for the first time. Two things block that:

1. Apple rejects apps that let people create an account but not delete it from inside the app (App Review guideline 5.1.1(v)). Lovli only has "Delete my memories".
2. The mobile app has no analytics, so there is no way to see activation or retention once strangers arrive.

## Ground rules

- Branch from `main`: `account-deletion-analytics`.
- Three tasks: A, B, C. One commit per task. STOP after each task and report (files changed, test output, anything this prompt got wrong). Wait for Aman before starting the next.
- Commit this prompt file with Task A.
- Do not touch `frontend/`. Do not run `expo prebuild`. Do not commit `mobile/ios` or `mobile/android`.
- Never run a test, script or curl against `https://api.lovli.in`. Backend tests are offline, using `backend/tests/_memstub.py`.
- `yarn.lock` is the only lockfile. Do not create `package-lock.json`. Aman has no global yarn, so use `npx yarn`.
- All user facing copy follows the no dash and no sparkle rules. Run `yarn lint:copy` before each mobile commit.
- Before each commit run: `pytest tests/ -q` in `backend/` (Task A), and `npx tsc --noEmit`, `yarn lint`, `yarn lint:copy` in `mobile/` (Tasks B and C).
- At the end push the branch and open a PR. Do not merge it.

---

## Task A: backend, `DELETE /api/auth/account`

Add one authenticated route in `backend/server.py`, next to the other `/auth/*` routes, using `Depends(get_current_user_id)`.

**It must hard delete, not deactivate.** Apple rejects deactivation.

Delete everything belonging to the calling user:

- `memory_cards`, `generations`, `ask_threads`, `user_preferences` by `user_id`
- `conversation_events` and every collection in `DERIVED_COLLECTIONS` (`backend/engine/memory.py`) by `user_id`
- `password_resets` by the user's email
- `waitlist` rows matching the user's `user_id` or email
- the `users` document, LAST, so a failure part way through can be retried with the same token

Do not trust this list. Grep the backend for every collection that stores `user_id` or the user's email and cover all of them. Report any you found that are not listed here.

Details that matter:

- Do NOT call `delete_user_memory()` as is. It writes a fresh `memory_reset` event after wiping, which would leave a row behind for a deleted account. Either add a parameter to skip the marker or delete the collections directly. Still call `invalidate_memory_context(user_id)`.
- Cancel or neutralise any pending debounced memory rebuild for this user so it cannot recreate derived documents after deletion.
- Return `{"ok": true}`. Calling it for an already deleted user returns 401 through the normal auth path, not a 500.
- After deletion the same email must be able to sign up again as a brand new account, by password or by Google.
- Log one line with the user id only. Never log the email.
- Check what a still valid JWT for a deleted user can do. `/auth/me` must not return 200, and no authenticated write route may recreate data for a user id that no longer exists. If `get_current_user_id` only decodes the token without checking the user exists, report the smallest safe fix and apply it only if it does not add a database read to every request without Aman agreeing. Report this clearly either way.

Tests: add `backend/tests/test_account_deletion.py` in the style of `test_password_reset.py` (`MemDb`, `TestClient`). Cover:

- every collection above is empty for the deleted user
- a second user's data is untouched in every collection
- no `memory_reset` event is left behind
- the old token no longer works on `/auth/me`
- signup with the same email succeeds afterwards and starts empty
- a Google only account (no `hashed_password`) can be deleted
- no token returns 401

Docs: add the route to `docs/API_CONTRACT.md`.

---

## Task B: mobile, "Delete my account" in Settings

1. `mobile/src/api/endpoints.ts`: add `deleteAccount()`.
2. `mobile/src/context/AuthContext.tsx`: add `deleteAccount()` to the context. It calls the API, then runs the same local cleanup as `logout`. Extract the shared cleanup into one helper so the two cannot drift. Also clear `LAST_INTENT_KEY`, which `logout` currently leaves behind, in both paths. If the API call fails, the user stays signed in and nothing local is cleared.
3. If `mobile/src/auth/google.ts` can revoke Google access cheaply, do it best effort on account deletion. It must never block or fail the deletion.
4. `mobile/app/settings.tsx`:
   - Add a row "Delete my account" in the PRIVACY card, directly under "Delete my memories". `testID="settings-row-delete-account"`.
   - `ValueRow` currently colours the label by comparing it to the string "Delete my memories". Replace that with a `destructive` prop and use it for both rows.
   - Add a second confirm sheet, same pattern as the existing one, with its own state. Do not reuse the memories sheet state.
     - Title: `Delete your account?`
     - Body: `Your account, every person, saved result and chat thread are removed for good. This cannot be undone. Type DELETE to confirm.`
     - Button: `Delete account`, and `Deleting…` while in flight
     - testIDs: `delete-account-sheet`, `delete-account-input`, `delete-account-button`
   - On success: `router.replace("/welcome")` and a toast `Your account is deleted.`
   - On failure: toast `Could not delete your account. Try again.` and keep the sheet open.
5. Both buttons need `accessibilityRole` and `accessibilityState`, matching the existing delete button.

No new native modules in this task. It must hot reload on Aman's current phone build.

---

## Task C: mobile, product analytics with PostHog

**Before writing code, ask Aman for the PostHog project key and which cloud region (EU or US) he created the project in.** The project key (starts with `phc_`) is a public identifier like an OAuth client id, so it may live in `eas.json` and `.env`. If he has not created the project yet, build everything so it is a silent no-op without a key, and leave the key empty.

Setup:

- Check the current install steps at https://posthog.com/docs/libraries/react-native before installing. At the time of writing the Expo command is `npx expo install posthog-react-native expo-file-system expo-application expo-device expo-localization`.
- Env vars: `EXPO_PUBLIC_POSTHOG_KEY` and `EXPO_PUBLIC_POSTHOG_HOST`. Add both to `mobile/.env.example` with a comment, and to every profile in `mobile/eas.json`.
- This adds native modules. Tell Aman plainly that the build on his phone must be rebuilt before analytics can run, and give him the exact steps. The app must still boot and work on a build made before this change: load the SDK lazily inside a try/catch so a missing native module degrades to a no-op instead of a crash.

One module owns everything: `mobile/src/lib/analytics.ts`. Screens never import `posthog-react-native` directly.

- Exports: `initAnalytics()`, `track(event, props?)`, `identify(userId)`, `resetAnalytics()`, `trackScreen(name)`.
- `track` takes a typed union of event names, so a typo is a compile error.
- No key means no-op. `__DEV__` means no-op unless `EXPO_PUBLIC_ANALYTICS_DEBUG=true`, so Aman's own development does not pollute the data.
- Every call is fire and forget. Analytics must never throw into the UI or delay an interaction. Same idiom as `mobile/src/lib/memory-events.ts`.
- Do not confuse this with `trackEvent` in `memory-events.ts`. That feeds the memory engine and stays exactly as it is.

**Privacy rules. These are not negotiable, the brand promise is that chats stay private:**

- Session replay OFF. Touch and text autocapture OFF.
- Never send chat text, screenshot content, reply text, a person's name, memory facts, the user's name or the user's email.
- `identify` uses the Lovli user id only, with no person properties except `plan`.
- Event properties are enums, booleans and small counts only.
- Screen names come from the route template (for example `memory/[id]`), never from a path containing an id.

Events (use PostHog's built in app lifecycle events for install and open, do not add a custom app opened event):

| Event | Properties | Where |
|---|---|---|
| `signup_completed` | `method`: password or google | `AuthContext` |
| `login_completed` | `method`: password, google or reset | `AuthContext` |
| `onboarding_completed` | none | `app/onboarding.tsx` |
| `sample_flow_viewed` | none | `app/sample.tsx` |
| `reply_generated` | `input`: screenshot or text, `language`, `vibe`, `has_person` | `app/(tabs)/reply.tsx` |
| `reply_generation_failed` | `reason`: limit, network or other | `app/(tabs)/reply.tsx` |
| `reply_copied` | `index` | `app/(tabs)/reply.tsx` |
| `limit_reached` | none | wherever the daily limit is surfaced |
| `paywall_viewed` | `source` | `app/paywall.tsx` |
| `waitlist_joined` | `plan` | `app/paywall.tsx` |
| `ask_lovli_message_sent` | `has_person` | `app/(tabs)/ask-lovli.tsx` |
| `decode_run` | none | `app/decode.tsx` |
| `feature_run` | `feature_id` | `app/feature/[id].tsx` |
| `memory_card_created` | none | memory add flow |
| `account_deleted` | none | `AuthContext`, sent before reset |

Wiring:

- Call `initAnalytics()` once in `mobile/app/_layout.tsx`. Track screens there from the router's segments.
- `identify` when a session is established or restored. `resetAnalytics()` on logout and after account deletion.
- Google sign in and password login both go through `establishSession`, so pass the method in rather than guessing.

Copy: add one honest line to `mobile/src/components/PrivacySheet.tsx`:

`Lovli counts basic usage, like how often replies are generated, to improve the app. Your chats and screenshots are never part of that.`

Docs: add a short "Analytics" section to `docs/ENVIRONMENT_VARIABLES.md` listing the two env vars and the privacy rules above.

---

## Final report

After Task C, list: every file changed, the three commit hashes, full output of pytest, tsc, lint and lint:copy, the collections you found in Task A that were not in this prompt, what you found about stale tokens for deleted users, and the exact rebuild steps Aman needs for Task C.
