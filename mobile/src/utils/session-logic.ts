// The rule for the session check at launch (9.1, decided after Phase 4).
//
// The app holds a token and asks the server who it belongs to. If that call
// fails, the failure decides what happens to the token:
//
//   refused      the server answered 401. The session is over (expired or
//                revoked token, or the account is gone). The token is removed.
//   unreachable  anything else: no connection, a timeout, a server error, or
//                an answer that is not about the session. The session may be
//                perfectly good, so the token stays and the splash screen
//                holds until the check can run again.
//
// Only a 401 may sign someone out. A dead connection never does.
export type SessionCheckFailure = "refused" | "unreachable";

/** The launch check gets its own, shorter limit (9.1, decided after Phase 5). */
export const LAUNCH_CHECK_TIMEOUT_MS = 10_000;

export function sessionCheckFailure(err: unknown): SessionCheckFailure {
  const status = (err as { response?: { status?: unknown } } | null | undefined)?.response?.status;
  return status === 401 ? "refused" : "unreachable";
}

// What the splash says while it holds (9.1, decided after Phase 5). "You're
// offline" is only true when the phone has no connection. With a connection,
// the check failed for a reason that is not the user's.
export type HoldingBanner = { variant: "caution" | "error"; title: string; body: string };

export const holdingBanner = (online: boolean): HoldingBanner =>
  online
    ? { variant: "error", title: "Something went wrong", body: "It's on our side, not yours." }
    : { variant: "caution", title: "You're offline", body: "I'll be ready when you're back." };
