// Where a freshly authenticated user lands. Shared by sign up, email login,
// Google sign in, password reset and the launch screen, so the rule lives in
// exactly one place.
//
// The consent screen comes first for anyone who has not answered it (see
// app/consent.tsx). After it, an account with no onboarding context goes to
// Quick setup and everyone else to the tabs.
import type { Router } from "expo-router";
import type { User } from "@/src/api/endpoints";
import { getAiConsentState } from "@/src/lib/ai-consent-state";
import { routeAfterSignIn } from "@/src/utils/consent-logic";

export const hasOnboardingContext = (user: User | null | undefined): boolean =>
  !!user?.preferred_platform || !!user?.onboarding_complete;

/** Dev auto login skips Quick setup so the tester lands on Reply. */
const DEV_AUTO_LOGIN = process.env.EXPO_PUBLIC_DEV_AUTO_LOGIN === "true";

export const needsQuickSetup = (user: User | null | undefined): boolean =>
  !hasOnboardingContext(user) && !DEV_AUTO_LOGIN;

export const routeAfterAuth = (user: User | null | undefined, router: Router) => {
  router.replace(routeAfterSignIn(getAiConsentState().value, needsQuickSetup(user)));
};
