// The notes switches (decision 7). They live on the phone only.
//
//   use_notes      "Use People notes when writing replies", on by default.
//                  Off: no person is sent with a reply request.
//   suggest_notes  "Let chats suggest new notes", off by default.
//   per_person     "Let new chats suggest notes" on a person's profile.
//
// The switch in the person sheet, "Add this chat to Aanya's notes", is what
// decides for one chat. A new chat starts from the person's own switch if it
// was ever set, otherwise from `suggest_notes`. Both are off by default, so
// a new chat starts off unless the user has asked for more.
import { NOTES_PREFS_KEY } from "@/src/config/storage-keys";
import { storage } from "@/src/utils/storage";

export type NotesPrefs = {
  use_notes: boolean;
  suggest_notes: boolean;
  per_person: Record<string, boolean>;
};

export const DEFAULT_NOTES_PREFS: NotesPrefs = {
  use_notes: true,
  suggest_notes: false,
  per_person: {},
};

export const readNotesPrefs = async (): Promise<NotesPrefs> => {
  try {
    const raw = await storage.getItem<string>(NOTES_PREFS_KEY, "");
    if (!raw) return { ...DEFAULT_NOTES_PREFS, per_person: {} };
    const parsed = JSON.parse(raw) as Partial<NotesPrefs>;
    return {
      use_notes: parsed.use_notes !== false,
      suggest_notes: parsed.suggest_notes === true,
      per_person: parsed.per_person && typeof parsed.per_person === "object" ? parsed.per_person : {},
    };
  } catch {
    return { ...DEFAULT_NOTES_PREFS, per_person: {} };
  }
};

export const writeNotesPrefs = async (next: NotesPrefs): Promise<void> => {
  await storage.setItem(NOTES_PREFS_KEY, JSON.stringify(next)).catch(() => {});
};

/** Where the per chat switch starts for a new chat with this person. */
export const chatNotesDefault = (prefs: NotesPrefs, personId: string | null): boolean => {
  if (!personId) return false;
  const own = prefs.per_person[personId];
  return typeof own === "boolean" ? own : prefs.suggest_notes;
};
