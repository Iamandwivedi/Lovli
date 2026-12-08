// "Lovli noticed" guesses waiting for the user (decision 6 and 9.1).
// A guess about a person is never a fact until the user keeps it. Until then
// it lives on this phone only: at most 3 per person, dropped after 14 days,
// cleared on logout and by both delete flows.
import type { MemoryFact } from "@/src/api/endpoints";
import { PENDING_GUESSES_KEY } from "@/src/config/storage-keys";
import { storage } from "@/src/utils/storage";
import { PendingGuess, addPendingGuesses, prunePendingGuesses } from "@/src/utils/reply-logic";

type Store = Record<string, PendingGuess[]>;

const readStore = async (): Promise<Store> => {
  try {
    const raw = await storage.getItem<string>(PENDING_GUESSES_KEY, "");
    const parsed = raw ? (JSON.parse(raw) as Store) : {};
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
};

const writeStore = async (store: Store): Promise<void> => {
  const kept: Store = {};
  for (const [id, list] of Object.entries(store)) {
    if (Array.isArray(list) && list.length > 0) kept[id] = list;
  }
  if (Object.keys(kept).length === 0) await storage.removeItem(PENDING_GUESSES_KEY);
  else await storage.setItem(PENDING_GUESSES_KEY, JSON.stringify(kept));
};

/** The guesses still waiting for this person, newest first. */
export const readPendingGuesses = async (personId: string): Promise<PendingGuess[]> => {
  const store = await readStore();
  return prunePendingGuesses(store[personId] || []);
};

/** Keep what a chat suggested, minus anything already saved as a fact. */
export const savePendingGuesses = async (
  personId: string,
  suggested: MemoryFact[],
  savedFacts: MemoryFact[],
): Promise<void> => {
  if (suggested.length === 0) return;
  const store = await readStore();
  store[personId] = addPendingGuesses(store[personId] || [], suggested, savedFacts);
  await writeStore(store).catch(() => {});
};

/** Keep or Not true: either way the guess stops waiting. */
export const dropPendingGuess = async (personId: string, text: string): Promise<void> => {
  const store = await readStore();
  const key = text.trim().toLowerCase();
  store[personId] = (store[personId] || []).filter((g) => g.text.trim().toLowerCase() !== key);
  await writeStore(store).catch(() => {});
};

/** Deleting one person. */
export const clearPendingGuessesFor = async (personId: string): Promise<void> => {
  const store = await readStore();
  delete store[personId];
  await writeStore(store).catch(() => {});
};

/** "Delete all my data". */
export const clearAllPendingGuesses = async (): Promise<void> => {
  await storage.removeItem(PENDING_GUESSES_KEY);
};
