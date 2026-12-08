// The consent to send data to Anthropic, for screens.
//
// `useAiConsent()` is the current answer. `useAiConsentGate()` is what "Get
// replies", send in Ask Lovli and a tool's main button call first: it answers
// true at once when the user has agreed, and otherwise opens the consent
// screen and waits for the answer there.
import { useCallback, useSyncExternalStore } from "react";
import { useRouter } from "expo-router";
import {
  AiConsentState,
  getAiConsentState,
  subscribeAiConsent,
  waitForAiConsentAnswer,
} from "@/src/lib/ai-consent-state";
import { canSendToModel } from "@/src/utils/consent-logic";

export const useAiConsent = (): AiConsentState =>
  useSyncExternalStore(subscribeAiConsent, getAiConsentState, getAiConsentState);

export const useAiConsentGate = (): (() => Promise<boolean>) => {
  const router = useRouter();
  return useCallback(async () => {
    if (canSendToModel(getAiConsentState().value)) return true;
    const answer = waitForAiConsentAnswer();
    router.push({ pathname: "/consent", params: { mode: "ask" } });
    return answer;
  }, [router]);
};
