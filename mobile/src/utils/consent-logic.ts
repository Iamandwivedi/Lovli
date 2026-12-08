// Pure rules for the consent to send data to Anthropic (App Store guideline
// 5.1.2(i)). No React and no storage here, so every rule can be tested in
// scripts/test-pure-logic.js.

/** Null: never answered. True: agreed. False: "Not now", or agreed and later turned off. */
export type AiConsent = boolean | null;

/** What this phone holds. `synced` is whether the account has the same answer. */
export type LocalAiConsent = { value: boolean; synced: boolean };

/** Nothing is sent to the model without an explicit yes. */
export const canSendToModel = (consent: AiConsent): boolean => consent === true;

/**
 * Whether the consent screen is shown on the way in (after sign in, or at the
 * next launch). Only when the question has never been answered: "Not now" is
 * an answer, and the screen then waits for the first request instead.
 */
export const asksOnEntry = (consent: AiConsent): boolean => consent === null;

/** The account's answer, or undefined when the server does not know the field yet. */
export const cloudAiConsent = (prefs: unknown): AiConsent | undefined => {
  if (!prefs || typeof prefs !== "object" || !("ai_consent" in prefs)) return undefined;
  const value = (prefs as { ai_consent?: unknown }).ai_consent;
  return value === true || value === false ? value : null;
};

/**
 * Bring the phone's answer and the account's together at sign in and launch.
 *
 * - An answer given on this phone that the account does not have yet wins,
 *   and is sent again (`push`). That covers an answer given offline and a
 *   server that could not store it at the time.
 * - Otherwise the account's answer wins, so agreeing on one phone is enough
 *   for the next, and turning it off on one phone turns it off on all.
 * - With no answer anywhere, there is none.
 */
export function mergeAiConsent(
  local: LocalAiConsent | null,
  cloud: AiConsent | undefined,
): { value: AiConsent; push: boolean } {
  if (local && !local.synced) return { value: local.value, push: true };
  if (cloud === true || cloud === false) return { value: cloud, push: false };
  if (local) return { value: local.value, push: true };
  return { value: null, push: false };
}

export type AfterSignIn = "/consent" | "/onboarding" | "/(tabs)/reply";

/**
 * Where a signed in user goes next. The consent screen comes first, before
 * Quick setup for a new account and before the app for an existing one.
 */
export const routeAfterSignIn = (consent: AiConsent, needsQuickSetup: boolean): AfterSignIn => {
  if (asksOnEntry(consent)) return "/consent";
  return needsQuickSetup ? "/onboarding" : "/(tabs)/reply";
};

/** The server's refusal when its own check is on: 403 with this detail. */
export const AI_CONSENT_REQUIRED_CODE = "ai_consent_required";

export const isConsentRefusal = (status?: number, detail?: unknown): boolean =>
  status === 403 && detail === AI_CONSENT_REQUIRED_CODE;

/**
 * What the server said about an answer the app tried to store.
 * - "stored": the account has it.
 * - "unsupported": the server answered but does not know the field (a backend
 *   older than this build). The phone keeps the answer and sends it again later.
 * - "failed": no usable answer (no connection, a timeout, a server error).
 */
export type StoreOutcome = "stored" | "unsupported" | "failed";

export function storeOutcome(
  wanted: boolean,
  result: { ok: true; prefs: unknown } | { ok: false; status?: number },
): StoreOutcome {
  if (result.ok) return cloudAiConsent(result.prefs) === wanted ? "stored" : "unsupported";
  // An older server drops the unknown field and answers 400 "No fields to update".
  return result.status === 400 ? "unsupported" : "failed";
}
