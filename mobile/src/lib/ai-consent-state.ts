// The answer to "may what you share be sent to Anthropic", held in memory.
//
// This file imports nothing from the API layer on purpose: the four model
// calls in src/api/endpoints.ts read it to refuse a request the user has not
// agreed to, and src/lib/ai-consent.ts (which does talk to the server) writes
// it. Keeping it apart avoids a circular import between the two.
import { AiConsent, canSendToModel } from "@/src/utils/consent-logic";

export type AiConsentState = {
  value: AiConsent;
  /**
   * Whether the account has been asked this session. Until it has, a missing
   * answer may only mean this phone has not heard yet (a reinstall, a new
   * phone), so the app does not show the question on the strength of it.
   */
  checked: boolean;
};

let state: AiConsentState = { value: null, checked: false };
const listeners = new Set<() => void>();

export const getAiConsentState = (): AiConsentState => state;

export const setAiConsentState = (next: Partial<AiConsentState>): void => {
  const merged = { ...state, ...next };
  if (merged.value === state.value && merged.checked === state.checked) return;
  state = merged;
  listeners.forEach((notify) => notify());
};

export const subscribeAiConsent = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/** Thrown instead of sending, when the user has not agreed. */
export class AiConsentRequiredError extends Error {
  constructor() {
    super("ai_consent_required");
    this.name = "AiConsentRequiredError";
  }
}

/**
 * The last line of defence, called by each of the four model calls just
 * before the request is built. The screens ask first, so this should never
 * fire. It exists so that a path nobody thought of still sends nothing.
 */
export const assertAiConsent = (): void => {
  if (!canSendToModel(state.value)) throw new AiConsentRequiredError();
};

// ---- A request waiting on the consent screen ---------------------------------
// "Get replies" (or send, or a tool's button) opens the screen and waits here
// for the answer, then carries on or stops.
let pending: ((agreed: boolean) => void) | null = null;

export const waitForAiConsentAnswer = (): Promise<boolean> => {
  // A second request while one is waiting replaces it: the first gets a no.
  pending?.(false);
  return new Promise<boolean>((resolve) => {
    pending = resolve;
  });
};

export const settleAiConsentAnswer = (agreed: boolean): void => {
  const resolve = pending;
  pending = null;
  resolve?.(agreed);
};

export const hasPendingAiConsentRequest = (): boolean => pending !== null;
