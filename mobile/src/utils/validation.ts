// Small input checks. Pure, and covered by scripts/test-pure-logic.js.

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** True for something shaped like name@domain.tld. Leading and trailing spaces are ignored. */
export const isFullEmail = (value: string | null | undefined): boolean =>
  EMAIL.test((value || "").trim());

/** Shown under an email field that fails isFullEmail. */
export const EMAIL_ERROR = "Enter a full email address";
