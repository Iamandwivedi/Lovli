// What Lovli keeps (spec 5.12). Every retention line in the app lives here
// and nowhere else, so a claim is checked in one place.
//
// Each line was confirmed by Aman on 2026-12-06 against the retention audit
// of backend/server.py (9.1, item 4). Do not edit one without checking the
// backend again: a line that is no longer true must be set to null, and a
// null line renders nothing.
export type RetentionBlock = {
  title: string;
  line: string;
  /** Null until confirmed. A null line is not drawn. */
  retention: string | null;
};

export const RETENTION_BLOCKS: readonly RetentionBlock[] = [
  {
    title: "Screenshots you upload",
    line: "Used to read the chat and write your replies.",
    retention: "Not saved by Lovli",
  },
  {
    title: "Messages you paste or type",
    line: "Used to write your replies.",
    retention: "Kept with your reply history until you delete it",
  },
  {
    title: "Replies Lovli writes",
    line: "Shown to you and kept in your reply history.",
    retention: "Kept until you delete your reply history",
  },
  {
    // Reworded by Aman on 2026-12-07, once conversations moved onto the phone
    // (decision 8): only the latest one is also held by the account, and
    // logging out clears the rest.
    title: "Ask Lovli conversations",
    line: "Kept on this phone so you can come back to them. Delete any time.",
    retention: "On this phone until you log out or delete them. Your latest one stays with your account.",
  },
  {
    title: "People notes",
    line: "Only what you add or choose to keep.",
    retention: "Kept until you delete it",
  },
  {
    title: "How you write",
    line: "Replies you copy or edit, used to match your style. Pause or reset any time.",
    retention: "Kept until you reset it or delete your data",
  },
];

// Names the recipient (App Store guideline 5.1.2(i)). Anthropic is the only
// one: backend/llm_service.py has no other provider. Proposed by Claude on
// 2026-12-08, kept by Aman.
export const RETENTION_FOOTNOTE = "To write your replies, what you share is sent to Anthropic, our AI provider.";
