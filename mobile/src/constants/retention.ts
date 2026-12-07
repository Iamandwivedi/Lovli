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
    title: "Ask Lovli conversations",
    line: "Kept so you can come back to them. Delete any time.",
    retention: "Kept until you delete them",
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

export const RETENTION_FOOTNOTE = "To write your replies, what you share is sent to our AI provider.";
