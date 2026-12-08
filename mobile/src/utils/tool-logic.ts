// Pure rules for the More tools (spec 5.9, decisions 10 and 11). No React
// and no storage here, so every rule can be tested in
// scripts/test-pure-logic.js.
import type { DecodeResult, FeatureResult, TimelineEntry } from "@/src/api/endpoints";
import { TOOLS, ToolId } from "@/src/constants/tools";
import { QuoteLike, isReplyInputValid, joinSentences, quotesToManualText } from "@/src/utils/reply-logic";

/** Sent as the situation for "First message" (decision 10). */
export const FIRST_MESSAGE_SITUATION = "First message to someone new";

/** Sent as the goal for "Plan a date" (decision 10). */
export const PLAN_A_DATE_GOAL = "Plan a date";

// ---- What gets sent ---------------------------------------------------------------

export type ToolInputState = { typed: string; quotes: QuoteLike[]; shotCount: number };

/**
 * The chat for a tool. Pasted blocks are the chat, line by line, and what
 * was typed with them is a note about it. With no blocks, what was typed is
 * the chat. The same reading as a reply (9.1), in the one field a tool has.
 */
export function toolChatText(typed: string, quotes: QuoteLike[]): string {
  const note = typed.trim();
  if (quotes.length === 0) return note;
  return [quotesToManualText(quotes), note ? `Note from me: ${note}` : ""].filter(Boolean).join("\n\n");
}

/** "Improve my text": the user's own words are the draft. */
export function ownDraftText(typed: string, quotes: QuoteLike[]): string {
  const mine = quotes.filter((q) => q.speaker === "me").map((q) => q.text.trim());
  return [...mine, typed.trim()].filter(Boolean).join("\n");
}

export type ToolRequestBody = { manual_text?: string; draft_text?: string; text_secondary?: string };

/** The text fields for a tool that runs on /decode or /feature. */
export function toolRequest(toolId: ToolId, input: { typed: string; quotes: QuoteLike[] }): ToolRequestBody {
  if (toolId === "glow_up_reply") {
    // Anything pasted as "Their message" is the chat the draft answers.
    const theirs = quotesToManualText(input.quotes.filter((q) => q.speaker === "them"));
    return { draft_text: ownDraftText(input.typed, input.quotes), ...(theirs ? { manual_text: theirs } : {}) };
  }
  const manual_text = toolChatText(input.typed, input.quotes);
  if (toolId === "what_should_i_do") return { manual_text, text_secondary: PLAN_A_DATE_GOAL };
  return { manual_text };
}

const enoughText = (text: string): boolean => text.replace(/\s/g, "").length >= 3;

/** Whether the main button is enabled. */
export function toolInputValid(toolId: ToolId, s: ToolInputState): boolean {
  // The server needs the draft itself. A screenshot or their message alone is not one.
  if (toolId === "glow_up_reply") return enoughText(ownDraftText(s.typed, s.quotes));
  return isReplyInputValid({ typed: s.typed, shotCount: s.shotCount, quoteCount: s.quotes.length });
}

export const GIVE_ME_MORE = "Give me a bit more. Paste their message or describe what happened.";
export const NEED_OWN_TEXT = "Add the text you want to send.";

/**
 * The message under the text when the input is not enough. `blurred` is
 * whether the field has lost focus: nothing is said on every keystroke.
 */
export function toolInputHint(toolId: ToolId, s: ToolInputState, blurred: boolean): string | null {
  if (toolInputValid(toolId, s)) return null;
  const somethingElse = s.shotCount > 0 || s.quotes.length > 0;
  if (toolId === "glow_up_reply") {
    // Their message or a screenshot is here, but no draft: say so at once.
    if (somethingElse) return NEED_OWN_TEXT;
    return blurred && s.typed.trim().length > 0 ? NEED_OWN_TEXT : null;
  }
  return blurred && s.typed.trim().length > 0 && !somethingElse ? GIVE_ME_MORE : null;
}

/**
 * The status labels while a tool runs. The notes step shows only when notes
 * are sent. First message keeps its three labels as they are: its first one
 * already says "what you told me".
 */
export function toolStages(toolId: ToolId, notesFor?: string | null): string[] {
  const tool = TOOLS[toolId];
  const [first, ...rest] = tool.stages;
  if (!first) return [];
  return notesFor && tool.kind !== "replies"
    ? [first, `Checking what you told me about ${notesFor}`, ...rest]
    : [first, ...rest];
}

/** The headings of a tool's result. Improve my text has two of its own. */
export const resultHeadings = (toolId: ToolId): { read: string; good: string } => ({
  read: TOOLS[toolId].headings?.read ?? "Overall read",
  good: TOOLS[toolId].headings?.good ?? "Good signs",
});

/** Red flag check's safety tier: control, coercion, threats, isolation or abuse. */
export const isSafetyTier = (verdict: string): boolean => /^this is serious/i.test((verdict || "").trim());

// ---- The result ------------------------------------------------------------------

export const METER_LABELS = ["Not much", "Mixed", "Interested"] as const;

const METER_INDEX: Record<string, 0 | 1 | 2> = {
  "Not into it": 0,
  "Mixed signals": 1,
  "Leaning interested": 2,
};

export type ToolResultView = {
  headline: string;
  /** Decode only: which of the three segments is lit. Never a number on screen. */
  meter: 0 | 1 | 2 | null;
  /** Under the meter. Lovli's own words, so the name and never a pronoun. */
  caption: string | null;
  good: string[];
  watch: string[];
  also: string[];
  /** "What you could do next": one paragraph, or steps in order. */
  next: string[];
  replies: string[];
};

/** 9.1, decided after Phase 5. With nobody selected it says "they". */
export const toolCaption = (personName?: string | null): string =>
  personName && personName.trim()
    ? `Based on this chat only. I can't know what ${personName.trim()} is thinking.`
    : "Based on this chat only. I can't know what they're thinking.";

const clean = (value: unknown): string => (typeof value === "string" ? value.trim() : "");
const cleanList = (value: unknown): string[] => (Array.isArray(value) ? value.map(clean).filter(Boolean) : []);

/**
 * Decode (5.9). `whats_really_going_on` and `next_move.likely_outcome` have
 * no place in the drawn result and are left out.
 */
export function decodeView(result: DecodeResult, personName?: string | null): ToolResultView {
  const meter = METER_INDEX[clean(result?.vibe_label)];
  return {
    headline: clean(result?.vibe_headline),
    meter: meter === undefined ? null : meter,
    caption: toolCaption(personName),
    good: cleanList(result?.positive_signs),
    watch: cleanList(result?.watch_outs),
    also: [],
    next: [clean(result?.next_move?.wingman)].filter(Boolean),
    replies: [],
  };
}

/**
 * The four feature tools (5.9): points are sorted by their tone.
 *
 * `safetyTier` is the red flag check's most serious verdict. Nothing there is
 * headed "Good signs": a point the model marked positive still shows, under
 * "Also worth knowing", so the layout never plays the verdict down.
 */
export function featureView(result: FeatureResult, opts?: { safetyTier?: boolean }): ToolResultView {
  const points = Array.isArray(result?.points) ? result.points : [];
  const texts = (keep: (tone: string) => boolean) =>
    points.filter((p) => p && keep(p.tone)).map((p) => clean(p.text)).filter(Boolean);
  const good = opts?.safetyTier ? [] : texts((tone) => tone === "positive");
  return {
    headline: clean(result?.verdict),
    meter: null,
    caption: null,
    good,
    watch: texts((tone) => tone === "warning"),
    // "neutral", and anything unexpected, is still shown.
    also: texts((tone) => tone !== "warning" && (tone !== "positive" || !!opts?.safetyTier)),
    next: cleanList(result?.actions),
    replies: cleanList(result?.replies),
  };
}

/** The view for a tool's feature result, with the safety rule applied. */
export const featureViewFor = (toolId: ToolId, result: FeatureResult): ToolResultView =>
  featureView(result, { safetyTier: toolId === "red_flag_check" && isSafetyTier(clean(result?.verdict)) });

/** What the result offers at the bottom. */
export function resultActions(
  toolId: ToolId,
  view: Pick<ToolResultView, "replies">,
  hasPerson: boolean,
): { writeReply: boolean; askLovli: boolean; save: boolean } {
  const tool = TOOLS[toolId];
  return {
    writeReply: tool.writeReply === "always" || (tool.writeReply === "when_no_replies" && view.replies.length === 0),
    askLovli: !!tool.askLovli,
    save: tool.save && hasPerson,
  };
}

// ---- Red flag check: the safety behaviour is unchanged -------------------------------

/** The four verdicts the server allows, mildest first. */
export const RED_FLAG_VERDICTS = [
  "All clear, no red flags.",
  "Mild, but fixable.",
  "Pattern worth taking seriously.",
  "This is serious, please don't brush it off.",
] as const;


const ASK_SUFFIX = "Is this actually a big deal, or am I overthinking it?";
// The safety tier never invites the user to play it down.
const ASK_SUFFIX_SAFETY = "Help me think through what to do next. I want to handle this safely.";

/**
 * The message "Ask Lovli about this" starts the conversation with: the
 * verdict, the first two reasons as the server gave them, then the question.
 */
export function askAboutRedFlag(result: Pick<FeatureResult, "verdict" | "points">): string {
  const verdict = clean(result?.verdict);
  const points = joinSentences(
    (Array.isArray(result?.points) ? result.points : [])
      .map((p) => clean(p?.text))
      .filter(Boolean)
      .slice(0, 2),
  );
  const suffix = isSafetyTier(verdict) ? ASK_SUFFIX_SAFETY : ASK_SUFFIX;
  return [`I just used "${TOOLS.red_flag_check.title}". Your take was: "${verdict}"`, points, suffix]
    .filter(Boolean)
    .join(" ");
}

// ---- Saving to a person's notes --------------------------------------------------------

/** The moment "Save to Aanya's notes" adds to the story: the tool and its headline. */
export const savedToolMoment = (toolId: ToolId, headline: string, dateLabel: string, dateIso: string): TimelineEntry => ({
  title: TOOLS[toolId].title,
  date_label: dateLabel,
  date: dateIso,
  detail: headline.trim() || null,
  upcoming: false,
});
