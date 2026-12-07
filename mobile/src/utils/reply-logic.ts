// Pure reply-flow logic — dependency-free so scripts/test-pure-logic.js can
// load it without React Native.
import type { MemoryCard, Replies, TimelineEntry } from "@/src/api/endpoints";
import { isToolMomentTitle } from "@/src/constants/tools";

/** Folds situation chip + note + tone hint into the single `user_note` field. */
export function buildUserNote(
  situation: string | null,
  note: string,
  toneHint?: string | null,
): string | undefined {
  const parts: string[] = [];
  if (situation) parts.push(`Situation: ${situation.toLowerCase()}.`);
  if (note.trim()) parts.push(`Note from me: ${note.trim()}`);
  if (toneHint) parts.push(`Tone adjustment: make the reply ${toneHint.toLowerCase()}.`);
  return parts.length ? parts.join(" ") : undefined;
}

const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;

export const relativeDays = (iso: string, now = new Date()): string => {
  const [y, m, d] = iso.split("-").map(Number);
  const then = new Date(y, m - 1, d);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diff = Math.round((today.getTime() - then.getTime()) / 86400000);
  if (diff === 0) return "today";
  if (diff === 1) return "yesterday";
  if (diff === -1) return "tomorrow";
  if (diff < 0) return `in ${-diff} days`;
  if (diff < 30) return `${diff} days ago`;
  const months = Math.round(diff / 30);
  return months <= 1 ? "a month ago" : `${months} months ago`;
};

/** The continuity strip's line for a person (research §5): upcoming plan first,
 *  then the latest past moment, then a remembered fact, then card meta. */
export function continuityLine(card: MemoryCard, now = new Date()): string {
  const timeline: TimelineEntry[] = card.timeline || [];
  const upcoming = timeline.find((e) => e.upcoming);
  if (upcoming) {
    const when = upcoming.date && ISO_RE.test(upcoming.date)
      ? relativeDays(upcoming.date, now)
      : upcoming.date_label || "";
    return [`coming up: ${upcoming.title}`, when].filter(Boolean).join(" · ");
  }
  const past = [...timeline].reverse().find((e) => !e.upcoming);
  if (past) {
    const when = past.date && ISO_RE.test(past.date)
      ? relativeDays(past.date, now)
      : past.date_label || "";
    return [`last time: ${past.title}`, when].filter(Boolean).join(" · ");
  }
  const fact = (card.facts || []).find((f) => f.kind !== "avoid");
  if (fact) return `I remember: ${fact.text}`;
  const bits = [card.platform, card.stage || card.relationship_stage].filter(Boolean);
  return bits.length ? bits.join(" · ") : "nothing saved yet, tap to add";
}

// =============================================================================
// Ivory & Cobalt reply flow (spec sections 5.2 to 5.6, 6.2, 6.3, 9 and 9.1).
// =============================================================================

/** Minimum time a Writing status label stays up, so it can be read. */
export const STAGE_MS = 700;

/** The status labels on the Writing screen. Each one names a real step. */
export function buildGenerationStages(personName?: string | null): string[] {
  return [
    "Reading the conversation",
    personName
      ? `Checking what you told me about ${personName}`
      : "Checking what you've told me so far",
    "Reading the room",
    "Writing three options",
  ];
}

/** The loading dots replace a trailing ellipsis on a status label. */
export const stripEllipsis = (label: string): string => label.replace(/\s*(\.{3}|…)\s*$/, "");

// ---- What gets sent ---------------------------------------------------------

export type QuoteSpeaker = "them" | "me";
export type QuoteLike = { text: string; speaker: QuoteSpeaker };

const SPEAKER_PREFIX: Record<QuoteSpeaker, string> = { them: "Them: ", me: "Me: " };

/** Pasted blocks as chat lines, in order. Every line says who sent it. */
export function quotesToManualText(quotes: QuoteLike[]): string {
  const lines: string[] = [];
  for (const quote of quotes) {
    for (const raw of quote.text.split(/\r?\n/)) {
      const line = raw.trim();
      if (line) lines.push(`${SPEAKER_PREFIX[quote.speaker]}${line}`);
    }
  }
  return lines.join("\n");
}

/**
 * `manual_text` and `user_note` for a generation.
 * With pasted blocks: the blocks are the chat, and what the user typed is a
 * note about it. With none: the typed text is the chat, exactly as before.
 */
export function buildReplyInput(input: {
  typed: string;
  quotes: QuoteLike[];
  situation: string | null;
  toneHint?: string | null;
}): { manual_text: string; user_note: string | undefined } {
  const typed = input.typed.trim();
  if (input.quotes.length > 0) {
    return {
      manual_text: quotesToManualText(input.quotes),
      user_note: buildUserNote(input.situation, typed, input.toneHint),
    };
  }
  return {
    manual_text: typed,
    user_note: buildUserNote(input.situation, "", input.toneHint),
  };
}

const clip = (text: string, max: number): string =>
  text.length > max ? `${text.slice(0, max - 3).trimEnd()}...` : text;

/** The "replying to" quote: the last "Their message" block, on one line. */
export function replyingToQuote(quotes: QuoteLike[], max = 90): string | null {
  const last = [...quotes].reverse().find((q) => q.speaker === "them" && q.text.trim());
  if (!last) return null;
  return clip(last.text.replace(/\s+/g, " ").trim(), max);
}

/** "For Aanya · Hinglish · replying to “...”". Any missing part is left out. */
export function replyContextLine(parts: {
  personName?: string | null;
  languageLabel?: string | null;
  quote?: string | null;
}): string {
  const out: string[] = [];
  if (parts.personName) out.push(`For ${parts.personName}`);
  if (parts.languageLabel) out.push(parts.languageLabel);
  if (parts.quote) out.push(`replying to “${parts.quote}”`);
  return out.join(" · ");
}

// ---- Input state ------------------------------------------------------------

export type ReplyInputState = { typed: string; shotCount: number; quoteCount: number };

/** Nothing typed, pasted or attached. */
export const isReplyInputEmpty = (s: ReplyInputState): boolean =>
  s.shotCount === 0 && s.quoteCount === 0 && s.typed.trim().length === 0;

/** A screenshot, a pasted block, or at least three characters that are not spaces. */
export const isReplyInputValid = (s: ReplyInputState): boolean =>
  s.shotCount > 0 || s.quoteCount > 0 || s.typed.replace(/\s/g, "").length >= 3;

// ---- Which reply is the pick (decision 2) -------------------------------------

/** Tone labels when the server sends none. */
export const REPLY_LABEL_FALLBACK = ["Safe", "Flirty", "Bold"] as const;

/** The tone label for a reply: `reply_labels` first, then the fallback. */
export const replyToneLabel = (labels: string[] | null | undefined, index: number): string =>
  (labels?.[index] || "").trim() || REPLY_LABEL_FALLBACK[index] || "";

/** The middle reply, or the only one. */
export const pickIndex = (replies: string[]): number => (replies.length >= 2 ? 1 : 0);

/** The other replies, in their original order. */
export const alternativeIndices = (replies: string[]): number[] => {
  const pick = pickIndex(replies);
  return replies.map((_, i) => i).filter((i) => i !== pick);
};

// ---- Allowance ----------------------------------------------------------------

export type UsageLike = { daily_generation_count: number; daily_limit: number; plan: string };

/** Replies left today. Infinity on the paid plan. */
export const remainingReplies = (u: UsageLike): number =>
  u.plan === "pro" ? Infinity : Math.max(0, (u.daily_limit || 0) - (u.daily_generation_count || 0));

/** The allowance chip: "10 left today", "0 left today" or "Premium". */
export const allowanceLabel = (u: UsageLike): string =>
  u.plan === "pro" ? "Premium" : `${remainingReplies(u)} left today`;

// ---- Failures (6.3 and the mapping in 9.1) --------------------------------------

export type GenerationFailure =
  | "cancelled" // the user cancelled: no banner
  | "limit" // 429: the daily limit sheet
  | "too_large" // 413: the composer's "Upload failed" state
  | "failed" // 503 or another 4xx: "That didn't work"
  | "server" // any other 5xx: "Something went wrong"
  | "timeout" // the client timeout fired: "It took too long"
  | "network"; // no response at all: "Couldn't reach Lovli"

export function classifyGenerationError(err: unknown): GenerationFailure {
  const e = (err && typeof err === "object" ? err : {}) as {
    response?: { status?: number };
    code?: string;
    name?: string;
    message?: string;
    __CANCEL__?: boolean;
  };
  if (e.code === "ERR_CANCELED" || e.name === "CanceledError" || e.name === "AbortError" || e.__CANCEL__) {
    return "cancelled";
  }
  const status = e.response?.status;
  if (typeof status === "number") {
    if (status === 429) return "limit";
    if (status === 413) return "too_large";
    if (status === 503) return "failed";
    if (status >= 500) return "server";
    return "failed";
  }
  if (e.code === "ECONNABORTED" || e.code === "ETIMEDOUT" || /timeout/i.test(e.message || "")) {
    return "timeout";
  }
  return "network";
}

export type BannerFailure = Exclude<GenerationFailure, "cancelled" | "limit" | "too_large">;

/**
 * The banner for each failure. "Nothing was used from your daily replies" is
 * only said when the server itself reported the failure (9.1, rule 7): never
 * after a cancel, a timeout or a dropped connection.
 *
 * `body` is for Reply home, where the message is back in the composer.
 * `bodyOnReplies` is the same sentence without that part, for a change that
 * failed while the earlier replies are still on screen.
 */
export const GENERATION_BANNERS: Record<
  BannerFailure,
  { title: string; body: string; bodyOnReplies: string }
> = {
  failed: {
    title: "That didn't work",
    body: "Nothing was used from your daily replies. Your message is still here.",
    bodyOnReplies: "Nothing was used from your daily replies.",
  },
  network: {
    title: "Couldn't reach Lovli",
    body: "Check your connection. Your message is still here.",
    bodyOnReplies: "Check your connection.",
  },
  timeout: {
    title: "It took too long",
    body: "Your message is saved. Try again, or shorten the chat.",
    bodyOnReplies: "Try again, or shorten the chat.",
  },
  server: {
    title: "Something went wrong",
    body: "It's on our side, not yours. Your message is saved.",
    bodyOnReplies: "It's on our side, not yours.",
  },
};

/** The analytics reason for a failed generation. Event props are unchanged. */
export const failureReason = (kind: GenerationFailure): "limit" | "network" | "other" =>
  kind === "limit" ? "limit" : kind === "network" || kind === "timeout" ? "network" : "other";

// ---- Insight ("Why these replies work") -----------------------------------------

type Insight = NonNullable<Replies["insight"]>;

/** A validated insight, or null when the card should be hidden. */
export function safeInsight(value: Replies["insight"]): Insight | null {
  const v = value;
  if (!v || typeof v !== "object") return null;
  if (v.temperature !== "warm" && v.temperature !== "mixed" && v.temperature !== "cold") {
    return null;
  }
  if (typeof v.whats_going_on !== "string" || !v.whats_going_on.trim()) return null;
  if (typeof v.wingman_advice !== "string" || !v.wingman_advice.trim()) return null;
  const noticing = Array.isArray(v.noticing)
    ? v.noticing.filter((s) => typeof s === "string" && s.trim()).slice(0, 3)
    : [];
  return { ...v, noticing };
}

/** Short observations joined into one paragraph of sentences. */
export const joinSentences = (items: string[]): string =>
  items
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => (/[.!?…]$/.test(s) ? s : `${s}.`))
    .join(" ");

// ---- People on Reply home ---------------------------------------------------------

/** "Talking stage · 3 weeks" or "College friend". Empty when nothing is saved. */
export function stageLine(card: Pick<MemoryCard, "relationship_stage" | "stage" | "stage_duration">): string {
  const stage = (card.relationship_stage || card.stage || "").trim();
  if (!stage) return "";
  const duration = (card.stage_duration || "").trim();
  return duration ? `${stage} · ${duration}` : stage;
}

/** The title of the timeline entry that "Save this to notes" writes. */
export const SENT_REPLY_TITLE = "You sent a reply";

/**
 * The pick up card's second line: the latest past moment, else the stage.
 * A saved reply and a result saved from a tool are not conversations.
 */
export function lastConversationLine(card: MemoryCard): string {
  const past = [...(card.timeline || [])]
    .reverse()
    .find((e) => !e.upcoming && !!e.title && e.title !== SENT_REPLY_TITLE && !isToolMomentTitle(e.title));
  if (past) return `Last conversation: ${past.title}`;
  return stageLine(card);
}

/** The person used in the last successful generation, else the newest card. */
export function recentPerson(cards: MemoryCard[], lastPersonId?: string | null): MemoryCard | null {
  if (cards.length === 0) return null;
  const last = lastPersonId ? cards.find((c) => c.id === lastPersonId) : null;
  if (last) return last;
  return [...cards].sort((a, b) => (b.created_at || "").localeCompare(a.created_at || ""))[0];
}

const ISO_DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

const latestEntryTime = (card: MemoryCard): number => {
  let latest = 0;
  for (const e of card.timeline || []) {
    if (e.date && ISO_DAY_RE.test(e.date)) latest = Math.max(latest, Date.parse(e.date) || 0);
  }
  return latest;
};

/** People for the person sheet: the latest timeline entry first, then the newest card. */
export function sortByRecent(cards: MemoryCard[]): MemoryCard[] {
  return [...cards].sort((a, b) => {
    const diff = latestEntryTime(b) - latestEntryTime(a);
    if (diff !== 0) return diff;
    return (b.created_at || "").localeCompare(a.created_at || "");
  });
}

/**
 * Whether "Upload screenshot" and "Paste a message" stack in the composer.
 *
 * Side by side, each button is half the composer and needs about 157 wide
 * for "Upload screenshot" (icon 17, label 13 / 600). That is reached at 390
 * wide with standard text. Narrower than that, or with larger text, the
 * labels would be cut, so the buttons stack.
 */
export const COMPOSER_ACTIONS_SIDE_BY_SIDE_FROM = 390;
export const composerActionsStacked = (width: number, fontScale = 1): boolean =>
  width / Math.max(1, fontScale || 1) < COMPOSER_ACTIONS_SIDE_BY_SIDE_FROM;

/**
 * Whether the buttons under Lovli's pick take two rows: "Copy reply" across
 * the card, then "Edit" and regenerate under it.
 *
 * On one row the three need about 280 inside the card, which a 360 wide
 * phone only just has. Below 375, or with larger text, "Copy reply" would be
 * squeezed past its label, so they take two rows.
 */
export const PICK_ACTIONS_ONE_ROW_FROM = 375;
export const pickActionsStacked = (width: number, fontScale = 1): boolean =>
  width / Math.max(1, fontScale || 1) < PICK_ACTIONS_ONE_ROW_FROM;

/** "Continue with Aanya", the first button on the pick up card. */
export const continueWithLabel = (name: string): string => `Continue with ${name}`;

/**
 * Whether the pick up card's two buttons stack.
 *
 * Side by side, "Continue with Aanya" gets 1.4 parts of the row to
 * "Someone new"'s 1. Its label is 14.5 / 600, about 7.8 wide per character.
 * When the label would not fit in that share (a long name, a narrow phone,
 * larger text), the buttons stack and each takes the full row.
 */
export function pickupButtonsStacked(width: number, name: string, fontScale = 1): boolean {
  const side = width < 340 ? 16 : 20; // screen padding
  const row = width - 2 * side - 2 * 16; // inside the card's padding
  const room = ((row - 8) * 1.4) / 2.4 - 2 * 10 - 2; // its share, less padding and border
  const label = continueWithLabel(name).length * 7.8 * Math.max(1, fontScale || 1);
  return label > room;
}

export type HomeTopBlock = "none" | "example" | "pickup" | "chips";

/**
 * Exactly one block sits above the composer, checked in this order (5.2).
 * One addition to the drawn order: a selected inspiration chip keeps the chips
 * on screen even once there is input, so what will be sent is never hidden.
 */
export function homeTopBlock(s: {
  hasInput: boolean;
  hasRealReply: boolean;
  personSelected: boolean;
  hasRecentPerson: boolean;
  /** The user chose "No one in particular", so the pick up card stays away. */
  personDismissed: boolean;
  /** An inspiration chip is selected and will be sent as the situation. */
  situationSelected?: boolean;
}): HomeTopBlock {
  if (s.situationSelected) return "chips";
  if (s.hasInput) return "none";
  if (!s.hasRealReply) return "example";
  if (!s.personSelected && s.hasRecentPerson && !s.personDismissed) return "pickup";
  return "chips";
}

// ---- "Lovli noticed" guesses kept on the phone (decision 6, 9.1) -----------------

export type PendingGuess = { text: string; kind: "like" | "avoid" | "date"; at: string };

export const MAX_PENDING_GUESSES = 3;
export const PENDING_GUESS_DAYS = 14;

const sameText = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Drops guesses older than 14 days and keeps the newest 3. */
export function prunePendingGuesses(list: PendingGuess[], now = new Date()): PendingGuess[] {
  const cutoff = now.getTime() - PENDING_GUESS_DAYS * 86400000;
  const fresh = list.filter((g) => {
    const t = Date.parse(g.at);
    return !!g.text && !Number.isNaN(t) && t >= cutoff;
  });
  const unique: PendingGuess[] = [];
  for (const g of [...fresh].sort((a, b) => Date.parse(b.at) - Date.parse(a.at))) {
    if (!unique.some((u) => sameText(u.text, g.text))) unique.push(g);
  }
  return unique.slice(0, MAX_PENDING_GUESSES);
}

/** Adds new guesses for a person, skipping anything already saved as a fact. */
export function addPendingGuesses(
  existing: PendingGuess[],
  incoming: { text: string; kind: "like" | "avoid" | "date" }[],
  savedFacts: { text: string }[],
  now = new Date(),
): PendingGuess[] {
  const at = now.toISOString();
  const fresh = incoming
    .filter((f) => f && typeof f.text === "string" && f.text.trim())
    .filter((f) => !savedFacts.some((s) => sameText(s.text, f.text)))
    .filter((f) => !existing.some((e) => sameText(e.text, f.text)))
    .map((f) => ({ text: f.text.trim(), kind: f.kind, at }));
  return prunePendingGuesses([...fresh, ...existing], now);
}
