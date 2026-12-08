// The six tools on the More tab (spec 5.9, decisions 10 and 11).
//
// Every tool shares one input layout and one result layout (ToolScreen).
// This file holds what differs: the copy, which backend call it makes, and
// what its result offers at the bottom.
//
// Backend mapping (decision 10). The ids of the four feature tools are the
// backend's own feature ids, and they are also the route: /feature/<id>.
//   Decode the chat      /decode
//   First message        /generate-replies with the situation "first message
//                        to someone new", shown on Your replies
//   Red flag check       /feature  red_flag_check
//   Plan a date          /feature  what_should_i_do, with the goal "Plan a date"
//   Improve my text      /feature  glow_up_reply
//   Resolve a conflict   /feature  settle_the_fight
// The backend's other feature ids (the_other_side, fair_verdict,
// breakup_clarity) have no tool any more and are left alone.
import type { IconName } from "@/src/components/Icon";

export type ToolId =
  | "decode"
  | "first_message"
  | "red_flag_check"
  | "what_should_i_do"
  | "glow_up_reply"
  | "settle_the_fight";

export type ToolConfig = {
  id: ToolId;
  /** The grid card's testID is `more-card-<cardId>`. Ids from before the redesign are kept. */
  cardId: string;
  title: string;
  /** The line under the title on the grid. */
  line: string;
  icon: IconName;
  intro: string;
  button: string;
  /** Null uses the composer's own placeholder, as on Reply home. */
  placeholder: string | null;
  /** How it runs: its own endpoint, the feature endpoint, or the reply flow. */
  kind: "decode" | "feature" | "replies";
  /** Status labels while it runs. Each one names a real step. */
  stages: readonly string[];
  /** "Paste a message" adds the user's own text here, not the other person's. */
  pasteIsMine?: boolean;
  /** The primary button under the result opens Reply home with the same chat. */
  writeReply: "always" | "when_no_replies" | "never";
  /** Offers "Ask Lovli about this" under the result. */
  askLovli?: boolean;
  /** Offers "Save to Aanya's notes" when a person is selected. */
  save: boolean;
  /** The result's own headings, where the shared ones do not fit. */
  headings?: { read?: string; good?: string };
  /** The replies are the answer, so they come straight after the headline. */
  repliesFirst?: boolean;
};

export const TOOLS: Record<ToolId, ToolConfig> = {
  decode: {
    id: "decode",
    cardId: "decode",
    title: "Decode the chat",
    line: "Understand the conversation.",
    icon: "search",
    intro: "Show me the chat and I'll tell you what I see in it.",
    button: "Decode it",
    placeholder: null,
    kind: "decode",
    stages: ["Reading the chat", "Looking at both sides", "Putting it into words"],
    writeReply: "always",
    save: true,
  },
  first_message: {
    id: "first_message",
    cardId: "first_message",
    title: "First message",
    line: "Start with confidence.",
    icon: "pen-line",
    intro: "Tell me about them and I'll help you start.",
    button: "Write it",
    placeholder: "Paste their profile or tell me about them...",
    kind: "replies",
    stages: ["Reading what you told me", "Finding a way in", "Writing your opener"],
    writeReply: "never",
    save: false,
  },
  red_flag_check: {
    id: "red_flag_check",
    cardId: "red_flag",
    title: "Red flag check",
    line: "Spot unhealthy patterns.",
    icon: "flag",
    intro: "Tell me what happened and I'll tell you what I see.",
    button: "Check it",
    placeholder: "Paste the chat or tell me what happened...",
    kind: "feature",
    stages: ["Reading what happened", "Looking for a pattern", "Being straight with you"],
    writeReply: "never",
    askLovli: true,
    save: true,
  },
  what_should_i_do: {
    id: "what_should_i_do",
    cardId: "what_to_do",
    title: "Plan a date",
    line: "Make your next move.",
    icon: "calendar",
    intro: "Tell me where things are and I'll help you plan the next step.",
    button: "Plan it",
    placeholder: "Paste the chat or tell me where things are...",
    kind: "feature",
    stages: ["Reading where things are", "Weighing the options", "Picking the next step"],
    writeReply: "when_no_replies",
    save: true,
  },
  glow_up_reply: {
    id: "glow_up_reply",
    cardId: "glow_reply",
    title: "Improve my text",
    line: "Make your draft sound better.",
    icon: "pencil",
    intro: "Paste your draft. I'll keep your voice and make it land better.",
    button: "Improve it",
    placeholder: "Paste the text you want to send...",
    kind: "feature",
    stages: ["Reading your draft", "Keeping your voice", "Making it land"],
    pasteIsMine: true,
    writeReply: "never",
    save: false,
    repliesFirst: true,
    // The headline says what was wrong with the draft, and the positive
    // points say why the new versions land better.
    headings: { read: "What I changed", good: "Why it works better" },
  },
  settle_the_fight: {
    id: "settle_the_fight",
    cardId: "settle_fight",
    title: "Resolve a conflict",
    line: "Find the right words.",
    icon: "handshake",
    intro: "Show me what happened and I'll help you find the words.",
    button: "Help me fix it",
    placeholder: "Paste the chat or tell me what happened...",
    kind: "feature",
    stages: ["Reading both sides", "Finding what set it off", "Working out the repair"],
    writeReply: "when_no_replies",
    save: true,
  },
};

/** The grid, in the order drawn. */
export const TOOL_ORDER: readonly ToolId[] = [
  "decode",
  "first_message",
  "red_flag_check",
  "what_should_i_do",
  "glow_up_reply",
  "settle_the_fight",
];

export const isToolId = (value: unknown): value is ToolId =>
  typeof value === "string" && Object.prototype.hasOwnProperty.call(TOOLS, value);

/** Where a tool's screen lives. Decode keeps its own route. */
export const toolHref = (id: ToolId): "/decode" | `/feature/${string}` =>
  id === "decode" ? "/decode" : `/feature/${id}`;

// A result saved from a tool lands in the person's story under the tool's
// name. Older builds saved it as "Decode saved" and the like. These are
// results, not conversations, so the "Last conversation" line skips them.
const SAVED_BEFORE = [
  "Decode saved",
  "Red flag check saved",
  "What should I do? saved",
  "Settle the fight saved",
  "The other side saved",
  "Fair verdict saved",
  "Breakup clarity saved",
  "Glow up my reply saved",
];
const TOOL_MOMENT_TITLES = new Set(
  [...TOOL_ORDER.map((id) => TOOLS[id].title), ...SAVED_BEFORE].map((title) => title.toLowerCase()),
);

export const isToolMomentTitle = (title: string | null | undefined): boolean =>
  TOOL_MOMENT_TITLES.has((title || "").trim().toLowerCase());
