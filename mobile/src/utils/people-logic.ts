// Pure rules for the People screens (spec 5.8, decision 21). No React and no
// storage here, so every rule can be tested in scripts/test-pure-logic.js.
import type { MemoryCard, MemoryCardInput, MemoryFact, TimelineEntry } from "@/src/api/endpoints";
import { relativeDayLabel } from "@/src/utils/ask-logic";

// ---- Stage --------------------------------------------------------------------

/** The four choices on the form. Single select, tap again to clear. */
export const STAGES = ["Just matched", "Talking stage", "Dating", "It's complicated"] as const;

/** What the card shows as its stage: the form's field first, then the older one. */
export const shownStage = (card: Pick<MemoryCard, "relationship_stage" | "stage">): string =>
  (card.relationship_stage || card.stage || "").trim();

/**
 * The chips for one person. A stage saved by an older build that is not one of
 * the four gets its own chip, so it can be seen and cleared, never lost.
 */
export function stageChoices(current: string): string[] {
  const value = current.trim();
  const known = STAGES.some((s) => s.toLowerCase() === value.toLowerCase());
  return value && !known ? [...STAGES, value] : [...STAGES];
}

// ---- Birthday (decision 21) -----------------------------------------------------
// A birthday is a timeline entry titled "Birthday": its label is the day and
// month as shown ("9 August"), its date is the next real date, and it is
// marked upcoming, so the existing reminders pick it up. That title is how
// the entry is found again, so it is what gets saved. On screen the row and
// the moment read "Aanya's birthday" (9.1, decided after Phase 5).

export const BIRTHDAY_TITLE = "Birthday";

/** "Aanya's birthday". Lovli's own strings use the name, never a pronoun. */
export const birthdayTitle = (name: string): string => `${name.trim()}'s birthday`;

export type DayMonth = { day: number; month: number }; // month is 1 to 12

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
] as const;
// A leap year, so 29 February is a day that can be typed.
const DAYS_IN_MONTH = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

const monthFromWord = (word: string): number => {
  if (word.length < 3) return 0;
  const index = MONTHS.findIndex((m) => m.toLowerCase().startsWith(word));
  return index < 0 ? 0 : index + 1;
};

const validDayMonth = (day: number, month: number): DayMonth | null =>
  Number.isInteger(day) && Number.isInteger(month) && month >= 1 && month <= 12 && day >= 1 && day <= DAYS_IN_MONTH[month - 1]
    ? { day, month }
    : null;

/**
 * Reads a day and a month from what was typed: "9 August", "9 Aug", "Aug 9",
 * "9th of August", "9/8", "09-08". With two numbers the day comes first,
 * unless only the other order can be a date. A year, if typed, is ignored:
 * it is never stored.
 */
export function parseBirthday(input: string): DayMonth | null {
  const tokens = (input || "")
    .toLowerCase()
    .replace(/(\d)(st|nd|rd|th)\b/g, "$1")
    .replace(/[,./\\-]+/g, " ")
    .split(/\s+/)
    .filter((t) => t && t !== "of" && t !== "the");
  if (tokens.length < 2 || tokens.length > 3) return null;
  const numbers: number[] = [];
  let month = 0;
  for (const token of tokens) {
    if (/^\d{1,4}$/.test(token)) numbers.push(Number(token));
    else if (/^[a-z]+$/.test(token) && !month && monthFromWord(token)) month = monthFromWord(token);
    else return null;
  }
  // A third part is only ever a year.
  const year = numbers.findIndex((n) => n > 31);
  if (year >= 0) numbers.splice(year, 1);
  if (month) return numbers.length === 1 ? validDayMonth(numbers[0], month) : null;
  if (numbers.length !== 2 || tokens.length === 3 && year < 0) return null;
  return validDayMonth(numbers[0], numbers[1]) ?? validDayMonth(numbers[1], numbers[0]);
}

/** "9 August" */
export const formatDayMonth = (dm: DayMonth): string => `${dm.day} ${MONTHS[dm.month - 1]}`;

const pad = (n: number) => String(n).padStart(2, "0");
const isLeap = (year: number) => (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
const isoFor = (year: number, dm: DayMonth) =>
  // 29 February is kept on the 28th in a year that has no 29th.
  `${year}-${pad(dm.month)}-${pad(dm.month === 2 && dm.day === 29 && !isLeap(year) ? 28 : dm.day)}`;
const isoToday = (now: Date) => `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;

/** The next real date for a day and month, today included, as "YYYY-MM-DD". */
export function nextOccurrence(dm: DayMonth, now = new Date()): string {
  const thisYear = isoFor(now.getFullYear(), dm);
  return thisYear >= isoToday(now) ? thisYear : isoFor(now.getFullYear() + 1, dm);
}

export const birthdayEntry = (dm: DayMonth, now = new Date()): TimelineEntry => ({
  title: BIRTHDAY_TITLE,
  date_label: formatDayMonth(dm),
  date: nextOccurrence(dm, now),
  detail: null,
  upcoming: true,
});

const isBirthday = (entry: TimelineEntry) => (entry.title || "").trim().toLowerCase() === BIRTHDAY_TITLE.toLowerCase();

const ISO_DAY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** The saved birthday, read from its label first and its date second. */
export function birthdayOf(card: Pick<MemoryCard, "timeline">): DayMonth | null {
  const entry = (card.timeline || []).find(isBirthday);
  if (!entry) return null;
  const fromLabel = parseBirthday(entry.date_label || "");
  if (fromLabel) return fromLabel;
  const iso = ISO_DAY_RE.exec(entry.date || "");
  return iso ? validDayMonth(Number(iso[3]), Number(iso[2])) : null;
}

/** "9 August", or "" when no birthday is saved. */
export const birthdayText = (card: Pick<MemoryCard, "timeline">): string => {
  const dm = birthdayOf(card);
  return dm ? formatDayMonth(dm) : "";
};

/** The timeline with the birthday set, replaced or (with null) removed. */
export function withBirthday(timeline: TimelineEntry[] | null | undefined, dm: DayMonth | null, now = new Date()): TimelineEntry[] {
  const rest = (timeline || []).filter((e) => !isBirthday(e));
  return dm ? [...rest, birthdayEntry(dm, now)] : rest;
}

/**
 * A birthday whose date has passed moves to its next real date, so the
 * reminder keeps working year after year. Null when nothing needs to move.
 */
export function rolledTimeline(timeline: TimelineEntry[] | null | undefined, now = new Date()): TimelineEntry[] | null {
  const list = timeline || [];
  const entry = list.find(isBirthday);
  if (!entry) return null;
  const dm = birthdayOf({ timeline: list });
  if (!dm) return null;
  const next = nextOccurrence(dm, now);
  if (entry.upcoming && entry.date === next) return null;
  return list.map((e) => (e === entry ? { ...e, date: next, upcoming: true } : e));
}

// ---- The list card ------------------------------------------------------------

export type PersonPill = { icon: "calendar" | "heart"; text: string };

/** Up to three pills: the birthday first, then saved likes and dates. */
export function personPills(card: MemoryCard, max = 3): PersonPill[] {
  const pills: PersonPill[] = [];
  const birthday = birthdayText(card);
  if (birthday) pills.push({ icon: "calendar", text: `Birthday: ${birthday}` });
  for (const fact of card.facts || []) {
    const text = (fact.text || "").trim();
    if (!text || fact.kind === "avoid") continue;
    pills.push({ icon: fact.kind === "date" ? "calendar" : "heart", text });
  }
  return pills.slice(0, max);
}

/** "Last chat with Lovli: 2 days ago". Empty when the phone has no time for it. */
export function lastChatLine(iso: string | null | undefined, now = new Date()): string {
  const when = relativeDayLabel(iso, now);
  return when ? `Last chat with Lovli: ${when.charAt(0).toLowerCase()}${when.slice(1)}` : "";
}

// ---- The profile ----------------------------------------------------------------

// Decision 16 as changed after Phase 5: Lovli's own strings use the person's
// name, never a pronoun.

/** "About Aanya" */
export const aboutHeading = (name: string): string => `About ${name.trim()}`;

/** The delete dialog's body (6.4). */
export const deletePersonBody = (name: string): string =>
  `This removes ${name.trim()}'s notes and timeline. Your past replies stay in history. This can't be undone.`;

export type AboutRow = { title: string; value: string };

/**
 * "How you met" with what was typed, and "Aanya's birthday". Only the rows
 * that have something saved. A card from an older build that has not been
 * saved in this form yet has no typed text: it shows the platform and the
 * city it was saved with.
 */
export function aboutRows(card: MemoryCard): AboutRow[] {
  const rows: AboutRow[] = [];
  const met = (card.where_met || "").trim() || [(card.platform || "").trim(), (card.city || "").trim()].filter(Boolean).join(" · ");
  if (met) rows.push({ title: "How you met", value: met });
  const birthday = birthdayText(card);
  if (birthday) rows.push({ title: birthdayTitle(card.nickname || ""), value: birthday });
  return rows;
}

/** A fact as its row shows it. Things to avoid say so. */
export const factRowText = (fact: MemoryFact): string => (fact.kind === "avoid" ? `Avoid: ${fact.text}` : fact.text);

/** Past moments in the order they were saved, then what is coming up. */
export function orderedTimeline(timeline: TimelineEntry[] | null | undefined): TimelineEntry[] {
  const list = timeline || [];
  return [...list.filter((e) => !e.upcoming), ...list.filter((e) => e.upcoming)];
}

/** A moment's title as the story shows it: the birthday carries the name. */
export const momentTitle = (entry: TimelineEntry, name: string): string =>
  isBirthday(entry) ? birthdayTitle(name) : entry.title;

/** "12 June", "21 June · Blue Tokai" or "Coming up · 9 August". */
export const timelineLine = (entry: TimelineEntry): string =>
  [entry.upcoming ? "Coming up" : "", (entry.date_label || "").trim(), (entry.detail || "").trim()].filter(Boolean).join(" · ");

export const sameFact = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase();

// ---- The form -------------------------------------------------------------------

export type PersonFormValues = {
  name: string;
  /** One of the chips, or "" for none. */
  stage: string;
  whereMet: string;
  /** As typed: "9 August". Empty means no birthday. */
  birthday: string;
  notes: string;
};

export type PersonFormProblem = "name" | "birthday";

// Older builds saved more things about a person, each in its own field. The
// form has no place for them, so the edit form gathers them where they can
// be read, changed or removed (9.1, decided after Phase 5 and Phase 6).
// Saving writes what the form shows and empties the older fields. Leaving
// without saving changes nothing.
//
// These nine go into Notes, each on its own line with a plain label.
export const OLDER_FIELDS = [
  ["likes", "Likes"],
  ["dislikes", "Dislikes"],
  ["communication_style", "How they talk"],
  ["inside_jokes", "Inside jokes"],
  ["important_dates", "Important dates"],
  ["best_approach", "What works"],
  ["boundaries", "Boundaries"],
  ["goal", "Goal"],
  ["current_situation", "Where things are"],
] as const;

// The platform and the city answer "How did you meet?" when nothing is typed
// there yet. When something is, they go into Notes like the rest.
export const PLACE_FIELDS = [
  ["platform", "Platform"],
  ["city", "City"],
] as const;

export type OlderField = (typeof OLDER_FIELDS)[number][0] | (typeof PLACE_FIELDS)[number][0];

const filled = (card: MemoryCard, key: OlderField): string => (card[key] || "").trim();

/** The older fields that have something in them. Saving empties every one. */
export const olderFieldsOf = (card: MemoryCard): OlderField[] =>
  [...OLDER_FIELDS, ...PLACE_FIELDS].map(([key]) => key).filter((key) => filled(card, key));

/** "How did you meet?": what was typed, else the platform and the city, joined. */
export const whereMetWithOlderFields = (card: MemoryCard): string =>
  (card.where_met || "").trim() || PLACE_FIELDS.map(([key]) => filled(card, key)).filter(Boolean).join(", ");

/** The notes, then one line for each older field that has something in it. */
export function notesWithOlderFields(card: MemoryCard): string {
  // With "How did you meet?" already answered, the platform and the city are notes.
  const fields = (card.where_met || "").trim() ? [...OLDER_FIELDS, ...PLACE_FIELDS] : OLDER_FIELDS;
  const lines = fields.filter(([key]) => filled(card, key)).map(([key, label]) => `${label}: ${filled(card, key)}`);
  return [(card.notes || "").trim(), ...lines].filter(Boolean).join("\n");
}

export const formFromCard = (card: MemoryCard): PersonFormValues => ({
  name: card.nickname || "",
  stage: shownStage(card),
  whereMet: whereMetWithOlderFields(card),
  birthday: birthdayText(card),
  notes: notesWithOlderFields(card),
});

export const EMPTY_PERSON_FORM: PersonFormValues = { name: "", stage: "", whereMet: "", birthday: "", notes: "" };

/** What stops the form from saving, if anything. */
export function personFormProblem(values: PersonFormValues): PersonFormProblem | null {
  if (!values.name.trim()) return "name";
  if (values.birthday.trim() && !parseBirthday(values.birthday)) return "birthday";
  return null;
}

/** The body for a new person. Only what was typed is sent. */
export function newPersonBody(values: PersonFormValues, now = new Date()): MemoryCardInput {
  const body: MemoryCardInput = { nickname: values.name.trim() };
  if (values.stage.trim()) body.relationship_stage = values.stage.trim();
  if (values.whereMet.trim()) body.where_met = values.whereMet.trim();
  if (values.notes.trim()) body.notes = values.notes.trim();
  const dm = parseBirthday(values.birthday);
  if (dm) body.timeline = [birthdayEntry(dm, now)];
  return body;
}

/**
 * The patch for an edit: only what changed. An empty patch means there is
 * nothing to save.
 *
 * A card from an older build opens with its older fields gathered into Notes
 * and "How did you meet?" (see OLDER_FIELDS and PLACE_FIELDS). Saving it
 * writes both as they now read and empties those fields, so what is saved is
 * exactly what the form showed.
 */
export function personPatch(card: MemoryCard, values: PersonFormValues, now = new Date()): Partial<MemoryCardInput> {
  const patch: Partial<MemoryCardInput> = {};
  const name = values.name.trim();
  if (name && name !== (card.nickname || "")) patch.nickname = name;

  const stage = values.stage.trim();
  if (stage !== shownStage(card)) {
    // The server drops a null, so "" is what clears a field.
    patch.relationship_stage = stage;
    // The older stage field and its duration described the old stage.
    if (card.stage) patch.stage = "";
    if (card.stage_duration) patch.stage_duration = "";
  }

  const whereMet = values.whereMet.trim();
  if (whereMet !== (card.where_met || "").trim()) patch.where_met = whereMet;

  const notes = values.notes.trim();
  if (notes !== (card.notes || "").trim()) patch.notes = notes;
  // The server drops a null, so "" is what empties a field.
  for (const key of olderFieldsOf(card)) patch[key] = "";

  const before = birthdayOf(card);
  const after = values.birthday.trim() ? parseBirthday(values.birthday) : null;
  const changed = (before?.day ?? 0) !== (after?.day ?? 0) || (before?.month ?? 0) !== (after?.month ?? 0);
  if (changed) patch.timeline = withBirthday(card.timeline, after, now);

  return patch;
}
