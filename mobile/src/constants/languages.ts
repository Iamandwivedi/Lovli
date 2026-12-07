// Reply languages: what the user sees against what is stored and sent.
//
// The stored values are the API's and never change. The third option is
// stored as "Hindi + English mixed" and shown as "Hindi" in Latin script
// (decided after Phase 0): it makes the model write Hindi in Roman script,
// never Devanagari, so a Devanagari label would promise the wrong thing.
import type { Language } from "@/src/api/endpoints";

export const LANGUAGE_OPTIONS: readonly { value: Language; label: string }[] = [
  { value: "English", label: "English" },
  { value: "Hindi + English mixed", label: "Hindi" },
  { value: "Hinglish", label: "Hinglish" },
];

export const DEFAULT_LANGUAGE: Language = "Hinglish";

/** The label for a stored language value. Unknown values fall back to the default. */
export const languageLabel = (value: string | null | undefined): string =>
  LANGUAGE_OPTIONS.find((o) => o.value === value)?.label ??
  LANGUAGE_OPTIONS.find((o) => o.value === DEFAULT_LANGUAGE)!.label;
