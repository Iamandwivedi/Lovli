// Pure Ask Lovli logic (spec 5.7, decisions 8 and 9, and 9.1). No imports
// that run, so scripts/test-pure-logic.js can load it without React Native.
import type { AskLovliTurn } from "@/src/api/endpoints";

export type AskMessage = {
  id: string;
  role: "user" | "lovli";
  text: string;
  /** A user message that did not send. It can be retried. */
  failed?: boolean;
};

export type AskConversation = {
  id: string;
  /** The first user message, on one line. */
  title: string;
  /** Whose notes this conversation uses, or null for nobody. */
  personId: string | null;
  messages: AskMessage[];
  /** ISO times. Null when unknown (a conversation restored from the account). */
  createdAt: string | null;
  updatedAt: string | null;
};

/** The same cap the screen has always kept per conversation. */
export const MAX_ASK_MESSAGES = 60;

const oneLine = (text: string): string => text.replace(/\s+/g, " ").trim();

/** A conversation's title: its first user message, cut to one line. */
export function conversationTitle(firstMessage: string, max = 80): string {
  const line = oneLine(firstMessage);
  return line.length > max ? `${line.slice(0, max - 3).trimEnd()}...` : line;
}

/** What Lovli is shown as the conversation so far: only turns that went through. */
export function historyFor(messages: AskMessage[], exceptId?: string): AskLovliTurn[] {
  return messages
    .filter((m) => !m.failed && m.id !== exceptId)
    .map((m) => ({ role: m.role, text: m.text }));
}

/** Lovli's answer as paragraphs: blank lines and line breaks both split. */
export function splitParagraphs(text: string): string[] {
  return text
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);
}

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/** "Today", "Yesterday", "3 days ago", "Last week". Empty when unknown. */
export function relativeDayLabel(iso: string | null | undefined, now = new Date()): string {
  if (!iso) return "";
  const then = new Date(iso);
  if (Number.isNaN(then.getTime())) return "";
  const days = Math.round((startOfDay(now) - startOfDay(then)) / 86400000);
  if (days < 0) return "";
  if (days === 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 7) return `${days} days ago`;
  if (days < 14) return "Last week";
  if (days < 30) return `${Math.floor(days / 7)} weeks ago`;
  if (days < 60) return "Last month";
  return `${Math.floor(days / 30)} months ago`;
}

export const NO_ONE = "No one in particular";

/** The second line of a history row: "About Aanya · Today". */
export function conversationSubtitle(
  personName: string | null | undefined,
  updatedAt: string | null | undefined,
  now = new Date(),
): string {
  const who = personName ? `About ${personName}` : NO_ONE;
  const when = relativeDayLabel(updatedAt, now);
  return when ? `${who} · ${when}` : who;
}

/** Newest first. Conversations with no known time go last. */
export function sortConversations(list: AskConversation[]): AskConversation[] {
  const time = (c: AskConversation) => Date.parse(c.updatedAt || c.createdAt || "") || 0;
  return [...list].sort((a, b) => time(b) - time(a));
}

/**
 * The server keeps one thread: the conversation that was used last. This
 * finds which conversation on the phone that is, by Lovli's last answer in
 * it (long enough to be unique). Null means the phone does not have it.
 */
export function findServerConversation(
  conversations: AskConversation[],
  serverTurns: AskLovliTurn[],
): string | null {
  const last = [...serverTurns].reverse().find((t) => t.role === "lovli" && t.text.trim());
  if (!last) return null;
  const fingerprint = last.text.trim();
  const match = conversations.find((c) =>
    c.messages.some((m) => m.role === "lovli" && m.text.trim() === fingerprint),
  );
  return match ? match.id : null;
}

/** A conversation built from the account's thread (a new phone or a reinstall). */
export function conversationFromServer(turns: AskLovliTurn[], id: string): AskConversation {
  const usable = turns.filter(
    (t) => (t.role === "user" || t.role === "lovli") && typeof t.text === "string" && t.text.trim(),
  );
  const first = usable.find((t) => t.role === "user");
  return {
    id,
    title: conversationTitle(first ? first.text : usable[0]?.text || ""),
    // The account does not say whose notes it used, so none are used from here on.
    personId: null,
    messages: usable
      .slice(-MAX_ASK_MESSAGES)
      .map((t, i) => ({ id: `${id}-restored-${i}`, role: t.role, text: t.text })),
    // When it was last used is not known, so no date is shown for it.
    createdAt: null,
    updatedAt: null,
  };
}

/** The old single thread kept by earlier builds, as one conversation. */
export function conversationFromLegacy(raw: unknown, id: string): AskConversation | null {
  if (!Array.isArray(raw)) return null;
  const messages: AskMessage[] = [];
  raw.forEach((m, i) => {
    const item = m as Partial<AskMessage> | null;
    if (!item || (item.role !== "user" && item.role !== "lovli")) return;
    if (typeof item.text !== "string" || !item.text.trim()) return;
    messages.push({
      id: typeof item.id === "string" && item.id ? item.id : `${id}-legacy-${i}`,
      role: item.role,
      text: item.text,
      ...(item.failed ? { failed: true } : {}),
    });
  });
  if (messages.length === 0) return null;
  const first = messages.find((m) => m.role === "user") || messages[0];
  return {
    id,
    title: conversationTitle(first.text),
    personId: null,
    messages: messages.slice(-MAX_ASK_MESSAGES),
    createdAt: null,
    updatedAt: null,
  };
}

/**
 * Lovli's latest answer: "Write me a reply" sits under it. A message that
 * failed after it does not move the pill, as on the artboard.
 */
export function latestAnswerId(messages: AskMessage[]): string | null {
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    if (messages[i].role === "lovli") return messages[i].id;
  }
  return null;
}

// ---- Deleting a conversation -------------------------------------------------

/** One dialog for the conversation's own menu and the trash buttons in the list. */
export const DELETE_CONVERSATION = {
  title: "Delete this conversation?",
  body: "This can't be undone.",
  confirm: "Delete",
  cancel: "Cancel",
  failed: "Could not delete this conversation.",
} as const;
