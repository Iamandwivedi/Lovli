// Auth context — holds session state, token persisted in expo-secure-store.
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { AxiosError } from "axios";
import { router } from "expo-router";
import {
  Bootstrap,
  authGoogleToken,
  authLogin,
  authMe,
  authSignup,
  authTestLogin,
  deleteAccount as deleteAccountRequest,
  getBootstrap,
  resetPassword,
  User,
} from "@/src/api/endpoints";
import { loadAuthToken, setAuthToken, setUnauthorizedHandler } from "@/src/api/client";
import { storage } from "@/src/utils/storage";
import {
  ASK_PENDING_KEY,
  ASK_THREAD_KEY,
  GOAL_KEY,
  LAST_INTENT_KEY,
  NOTES_PREFS_KEY,
  PENDING_GUESSES_KEY,
  PREFS_KEY,
  REPLY_LOCAL_KEY,
  FACT_SOURCES_KEY,
  AI_CONSENT_KEY,
} from "@/src/config/storage-keys";
import { cancelAllNotifications, resyncNotificationsFromStorage } from "@/src/utils/notifications";
import { askStore } from "@/src/lib/ask-conversations";
import { hydrateFromCloud } from "@/src/lib/user-prefs";
import { loadAiConsent, markAiConsentChecked, reconcileAiConsent, resetAiConsent } from "@/src/lib/ai-consent";
import { revokeGoogleAccess, signOutGoogle } from "@/src/auth/google";
import { identify, resetAnalytics, track } from "@/src/lib/analytics";
import { LAUNCH_CHECK_TIMEOUT_MS, sessionCheckFailure } from "@/src/utils/session-logic";

// "onHold": a token is stored, but the launch check could not reach the
// server. Nobody is signed out for that: the splash screen waits and retries.
type Status = "checking" | "authed" | "unauthed" | "onHold";

type AuthContextValue = {
  user: User | null;
  status: Status;
  isAuthed: boolean;
  isChecking: boolean;
  /** The launch check could not reach the server. The session is kept. */
  isOnHold: boolean;
  /** Run the launch check again, from the splash screen's holding state. */
  retrySession: () => Promise<User | null>;
  /** Account state restored from the cloud at sign-in (null until it lands). */
  bootstrap: Bootstrap | null;
  login: (email: string, password: string) => Promise<User>;
  signup: (name: string, email: string, password: string) => Promise<User>;
  /** Native Google sign in: exchanges the device id_token for a Lovli session. */
  loginWithGoogle: (idToken: string) => Promise<User>;
  /** Forgot password, step 2: the emailed code plus the new password. Signs the user in. */
  completePasswordReset: (email: string, code: string, newPassword: string) => Promise<User>;
  logout: () => Promise<void>;
  /**
   * Deletes the account on the server for good, then clears this device the
   * same way logout does. Rejects, with nothing cleared and the user still
   * signed in, when the server call fails.
   */
  deleteAccount: () => Promise<void>;
  refreshMe: () => Promise<User | null>;
  updateUser: (user: User) => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

// Dev-only auto sign-in: needs BOTH the env flag and a dev build (__DEV__ is
// false in release builds, so this can never ship to production).
const DEV_AUTO_LOGIN = __DEV__ && process.env.EXPO_PUBLIC_DEV_AUTO_LOGIN === "true";

// Personal data kept on the device. Anything added here is wiped on logout and
// on account deletion alike, so one account never sees another's leftovers.
const LOCAL_SESSION_KEYS = [
  ASK_THREAD_KEY,
  ASK_PENDING_KEY,
  PREFS_KEY,
  GOAL_KEY,
  LAST_INTENT_KEY,
  NOTES_PREFS_KEY,
  PENDING_GUESSES_KEY,
  REPLY_LOCAL_KEY,
  FACT_SOURCES_KEY,
  AI_CONSENT_KEY,
];

// How a session came to exist, for the signup and login analytics events.
// Passed in by each caller so nothing has to guess after the fact.
type SessionSource =
  | { kind: "signup"; method: "password" | "google" }
  | { kind: "login"; method: "password" | "google" | "reset" };

// Google sign in creates the account on first use and the response has the
// same shape either way. Both timestamps come from the server, so comparing
// them is immune to a wrong clock on the phone: a brand new account was
// created and first logged in within the same request.
const isBrandNewAccount = (u: User): boolean => {
  const created = Date.parse(u.created_at || "");
  const lastLogin = Date.parse(u.last_login_at || "");
  if (Number.isNaN(created) || Number.isNaN(lastLogin)) return false;
  return Math.abs(lastLogin - created) < 10_000;
};

// The server answers a deletion request for an account that is already gone
// with this exact 401. It happens when the first request went through but its
// response was lost, so it counts as done rather than as a failure.
const isAccountAlreadyGone = (err: unknown): boolean => {
  const res = (err as AxiosError<{ detail?: unknown }>)?.response;
  return res?.status === 401 && res.data?.detail === "Account not found";
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [status, setStatus] = useState<Status>("checking");
  const [bootstrap, setBootstrap] = useState<Bootstrap | null>(null);

  /**
   * Pull the account's cloud state and replay it onto the device.
   *
   * This is what makes a reinstall or a new phone look like the old one:
   * preferences, the onboarding goal, and the latest Ask Lovli conversation
   * all live on the server keyed to the account. Best-effort — a failure here must never block
   * sign-in, since the app still works from whatever is cached locally.
   */
  const hydrateFromAccount = useCallback(async (): Promise<Bootstrap | null> => {
    try {
      const data = await getBootstrap();
      setBootstrap(data);
      setUser(data.user);
      await hydrateFromCloud(data.preferences);
      // The answer to "may this be sent to Anthropic" follows the account too.
      await reconcileAiConsent(data.preferences);
      // The Ask Lovli thread in `data.ask_thread` is taken in by AskContext,
      // which knows which conversations this phone already has.
      // Reminder schedules follow the restored preferences.
      resyncNotificationsFromStorage();
      return data;
    } catch {
      // The account could not be asked. The phone's own copy stands for now.
      markAiConsentChecked();
      return null;
    }
  }, []);

  const tryDevAutoLogin = useCallback(async (): Promise<User | null> => {
    try {
      const { access_token, user: u } = await authTestLogin();
      await setAuthToken(access_token);
      // As a real sign in does, so the consent answer is known before routing.
      await hydrateFromAccount();
      setUser(u);
      setStatus("authed");
      identify(u.id, u.plan);
      return u;
    } catch {
      // Backend gate is off or unreachable — fall back to the normal login screen.
      return null;
    }
  }, [hydrateFromAccount]);

  const refreshMe = useCallback(async (): Promise<User | null> => {
    const token = await loadAuthToken().catch(() => null);
    if (!token) {
      if (DEV_AUTO_LOGIN) {
        const devUser = await tryDevAutoLogin();
        if (devUser) return devUser;
      }
      setUser(null);
      setStatus("unauthed");
      return null;
    }
    // What this phone already knows about the consent answer, before routing.
    await loadAiConsent();
    try {
      const me = await authMe(LAUNCH_CHECK_TIMEOUT_MS);
      setUser(me);
      setStatus("authed");
      // A restored session: identify again, but it is not a login. The plan is
      // left out on purpose. Passing it would send one extra event on every
      // app launch, and it is already sent at each real sign in.
      identify(me.id);
      hydrateFromAccount();
      return me;
    } catch (err) {
      if (sessionCheckFailure(err) === "refused") {
        // Only a 401 ends the session. The forced sign out handler below has
        // already cleared the phone. This makes sure of the token and state.
        await setAuthToken(null);
        setUser(null);
        setStatus("unauthed");
        return null;
      }
      // No connection, a timeout (10 seconds here) or a server error. The
      // session may be fine, so the token stays and the splash screen holds.
      setStatus("onHold");
      return null;
    }
  }, [hydrateFromAccount, tryDevAutoLogin]);

  const retrySession = useCallback(() => {
    setStatus("checking");
    return refreshMe();
  }, [refreshMe]);

  useEffect(() => {
    refreshMe();
  }, [refreshMe]);

  /**
   * Everything that happens after the backend hands us a session, whichever
   * route produced it: persist the JWT, mark the app authed, and restore the
   * account's cloud state so a new device or new account looks right at once.
   */
  const establishSession = useCallback(
    async (
      { access_token, user: u }: { access_token: string; user: User },
      source: SessionSource,
    ) => {
      await setAuthToken(access_token);
      setUser(u);
      setStatus("authed");
      identify(u.id, u.plan);
      if (source.kind === "signup") track("signup_completed", { method: source.method });
      else track("login_completed", { method: source.method });
      await hydrateFromAccount();
      return u;
    },
    [hydrateFromAccount],
  );

  const login = useCallback(
    async (email: string, password: string) =>
      establishSession(await authLogin(email, password), { kind: "login", method: "password" }),
    [establishSession],
  );

  const signup = useCallback(
    async (name: string, email: string, password: string) =>
      establishSession(await authSignup(name, email, password), {
        kind: "signup",
        method: "password",
      }),
    [establishSession],
  );

  const loginWithGoogle = useCallback(
    async (idToken: string) => {
      const session = await authGoogleToken(idToken);
      return establishSession(session, {
        kind: isBrandNewAccount(session.user) ? "signup" : "login",
        method: "google",
      });
    },
    [establishSession],
  );

  const completePasswordReset = useCallback(
    async (email: string, code: string, newPassword: string) =>
      establishSession(await resetPassword(email, code, newPassword), {
        kind: "login",
        method: "reset",
      }),
    [establishSession],
  );

  /**
   * The one place that turns this device back into a signed out one. Logout
   * and account deletion both end here, so the two cannot drift.
   */
  const clearLocalSession = useCallback(async (opts?: { revokeGoogle?: boolean }) => {
    try {
      await setAuthToken(null);
      // Forget the Google account too, so the picker shows on the next sign in.
      // Deletion also withdraws the access the account granted to Lovli.
      if (opts?.revokeGoogle) await revokeGoogleAccess();
      else await signOutGoogle();
      // Personal local data must not leak across accounts (PR-V2-4 carry-in fix).
      for (const key of LOCAL_SESSION_KEYS) await storage.removeItem(key);
      // Ask Lovli conversations have one key each, so the store clears them.
      await askStore.clear();
      await cancelAllNotifications();
    } finally {
      // Later events on this device must not be tied to the old account.
      resetAnalytics();
      // The next account to sign in here answers for itself.
      resetAiConsent();
      setBootstrap(null);
      setUser(null);
      setStatus("unauthed");
    }
  }, []);

  // The cloud copies stay put: signing back in restores them.
  const logout = useCallback(() => clearLocalSession(), [clearLocalSession]);

  // A forced sign out: the server no longer accepts this session (the token
  // expired or was revoked, or the account is gone). The phone is cleared
  // exactly as on logout, so the next account to sign in here never inherits
  // the last one's preferences, notes switches, guesses or conversations.
  // A 401 that carried no session (a refused sign in) clears nothing.
  //
  // When it happens while the app is in use, the app also leaves the signed in
  // screens for the log in screen, as logout does. At launch the splash screen
  // is still deciding where to go, so nothing is navigated from here.
  const forcedSignOut = useRef(false);
  const statusRef = useRef(status);
  useEffect(() => {
    statusRef.current = status;
  }, [status]);
  useEffect(() => {
    setUnauthorizedHandler((hadSession) => {
      if (!hadSession) {
        resetAnalytics();
        setUser(null);
        setStatus("unauthed");
        return;
      }
      if (forcedSignOut.current) return; // several requests can fail at once
      forcedSignOut.current = true;
      const wasSignedIn = statusRef.current === "authed";
      clearLocalSession()
        .catch(() => {})
        .finally(() => {
          forcedSignOut.current = false;
          if (!wasSignedIn) return;
          try {
            // The tabs must not stay in the stack, one back swipe away.
            if (router.canDismiss()) router.dismissAll();
            router.replace("/login");
          } catch {
            // Navigation is not ready: the splash screen routes instead.
          }
        });
    });
  }, [clearLocalSession]);

  const deleteAccount = useCallback(async () => {
    try {
      await deleteAccountRequest();
    } catch (err) {
      // Any other failure leaves the account, the session and the device untouched.
      if (!isAccountAlreadyGone(err)) throw err;
    }
    // Sent while the id is still attached. clearLocalSession resets it next.
    track("account_deleted");
    await clearLocalSession({ revokeGoogle: true });
  }, [clearLocalSession]);

  const updateUser = useCallback((u: User) => setUser(u), []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      status,
      isAuthed: status === "authed",
      isChecking: status === "checking",
      isOnHold: status === "onHold",
      retrySession,
      bootstrap,
      login,
      signup,
      loginWithGoogle,
      completePasswordReset,
      logout,
      deleteAccount,
      refreshMe,
      updateUser,
    }),
    [
      user,
      status,
      bootstrap,
      login,
      signup,
      loginWithGoogle,
      completePasswordReset,
      logout,
      deleteAccount,
      refreshMe,
      retrySession,
      updateUser,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
};
