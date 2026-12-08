// Every word about sending data to Anthropic lives here, so it is checked and
// edited in one place. App Store guideline 5.1.2(i): say what is sent, who
// receives it and why, and get an explicit yes first.
//
// The list of what is sent must stay true to backend/server.py: the chat that
// was pasted or typed, a screenshot, and the selected person's name, stage and
// notes. Those three are the whole list while MEMORY_ENGINE_ENABLED is off in
// production, which Aman confirmed on 2026-12-08. Turning that setting on
// also sends a summary of how the user writes, so the body must name it
// first.
//
// The screen's copy is Aman's, approved on 2026-12-08. The row, the footnote
// and the two messages were proposed by Claude and approved with it.
export const AI_CONSENT = {
  title: "How Lovli writes your replies",
  body:
    "Lovli uses AI from Anthropic. When you ask for help, the chat you share, any screenshots, and your notes about that person are sent to Anthropic to write your reply.",
  second: "Nothing is sent until you ask.",
  agree: "Agree and continue",
  notNow: "Not now",
  terms: "Terms",
  privacy: "Privacy Policy",
  /** Agreeing could not be saved: nothing was recorded, so nothing proceeds. */
  saveFailedTitle: "Couldn't save that",
  saveFailedBody: "Check your connection and try again.",
  /** After "Not now" on the screen that came up for a request. */
  nothingSent: "Nothing was sent. I can't write for you without this.",
  /** The switch on What Lovli keeps. */
  rowTitle: "Send to Anthropic",
  rowLine: "Needed for replies, Ask Lovli and the tools.",
} as const;
