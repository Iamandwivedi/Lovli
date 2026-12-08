// Consent to send data to Anthropic: where the answer is kept and how it
// reaches the account (App Store guideline 5.1.2(i)).
//
// The account holds the record: `ai_consent` on the preferences, with the
// server's time of the answer. The phone keeps a copy so the app can decide
// at launch and offline, and so an answer the account does not have yet is
// not lost. `synced` on that copy says whether the account has it.
import type { AxiosError } from "axios";
import { patchPreferences } from "@/src/api/endpoints";
import { AI_CONSENT_KEY } from "@/src/config/storage-keys";
import { getAiConsentState, setAiConsentState, settleAiConsentAnswer } from "@/src/lib/ai-consent-state";
import {
  LocalAiConsent,
  StoreOutcome,
  cloudAiConsent,
  mergeAiConsent,
  storeOutcome,
} from "@/src/utils/consent-logic";
import { storage } from "@/src/utils/storage";

const readLocal = async (): Promise<LocalAiConsent | null> => {
  try {
    const raw = await storage.getItem<string>(AI_CONSENT_KEY, "");
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (typeof parsed?.value !== "boolean") return null;
    return { value: parsed.value, synced: parsed.synced === true };
  } catch {
    return null;
  }
};

const writeLocal = async (next: LocalAiConsent | null): Promise<void> => {
  if (next) await storage.setItem(AI_CONSENT_KEY, JSON.stringify(next)).catch(() => {});
  else await storage.removeItem(AI_CONSENT_KEY).catch(() => {});
};

/** Ask the account to store an answer, and say what came of it. */
const store = async (value: boolean): Promise<StoreOutcome> => {
  try {
    return storeOutcome(value, { ok: true, prefs: await patchPreferences({ ai_consent: value }) });
  } catch (err) {
    return storeOutcome(value, { ok: false, status: (err as AxiosError)?.response?.status });
  }
};

/** At launch, before the session check: what this phone already knows. */
export const loadAiConsent = async (): Promise<void> => {
  const local = await readLocal();
  setAiConsentState({ value: local ? local.value : null, checked: false });
};

/**
 * With the account's preferences in hand (sign in, or the launch refresh):
 * settle on one answer, and send the phone's along if the account lacks it.
 */
export const reconcileAiConsent = async (prefs: unknown): Promise<void> => {
  const { value, push } = mergeAiConsent(await readLocal(), cloudAiConsent(prefs));
  await writeLocal(value === null ? null : { value, synced: !push });
  setAiConsentState({ value, checked: true });
  if (push && value !== null && (await store(value)) === "stored") {
    // Only if nothing changed while the request was out.
    if (getAiConsentState().value === value) await writeLocal({ value, synced: true });
  }
};

/** The account could not be reached this time. Stop waiting on it. */
export const markAiConsentChecked = (): void => setAiConsentState({ checked: true });

/**
 * The user's answer, from the consent screen or the switch.
 *
 * Agreeing counts only once it is recorded: with no connection it fails, the
 * old answer stands and nothing is sent. Declining or turning it off takes
 * effect on this phone at once, whatever the network does, and reaches the
 * account when it next can.
 */
export const answerAiConsent = async (value: boolean): Promise<"saved" | "failed"> => {
  if (!value) {
    await writeLocal({ value: false, synced: false });
    setAiConsentState({ value: false, checked: true });
  }
  const outcome = await store(value);
  if (value && outcome === "failed") return "failed";
  await writeLocal({ value, synced: outcome === "stored" });
  setAiConsentState({ value, checked: true });
  return "saved";
};

/** Log out, a forced sign out or account deletion. The stored copy is wiped with the session keys. */
export const resetAiConsent = (): void => {
  settleAiConsentAnswer(false);
  setAiConsentState({ value: null, checked: false });
};
