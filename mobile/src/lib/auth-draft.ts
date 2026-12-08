// The email typed on the sign in screen, carried to its next step: the
// password step, sign up, or forgot password. Held in memory only. It is never
// written to storage and never put in a route param, so it cannot end up in a
// URL on the web build. Cleared once a session exists.

let email = "";

export const authDraft = {
  get: (): string => email,
  set: (value: string): void => {
    email = value.trim();
  },
  clear: (): void => {
    email = "";
  },
};
