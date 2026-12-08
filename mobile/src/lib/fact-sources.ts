// Which of a person's saved facts the user typed themselves (decision 21).
//
// The profile shows "Added by you" under those. The server keeps no source
// on a fact, so the phone remembers it, by the fact's text. A fact saved by
// an older build, or on another phone, has no entry here and shows no second
// line. Cleared on logout, on a forced sign out, when the person is deleted
// and by "Delete all my data".
import { FACT_SOURCES_KEY } from "@/src/config/storage-keys";
import { storage } from "@/src/utils/storage";

type Store = Record<string, string[]>;

const keyOf = (text: string) => text.trim().toLowerCase();

const readStore = async (): Promise<Store> => {
  try {
    const raw = await storage.getItem<string>(FACT_SOURCES_KEY, "");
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
  if (Object.keys(kept).length === 0) await storage.removeItem(FACT_SOURCES_KEY);
  else await storage.setItem(FACT_SOURCES_KEY, JSON.stringify(kept));
};

/** The facts this person has that were typed by the user, as lower case texts. */
export const readOwnFacts = async (personId: string): Promise<Set<string>> => {
  const store = await readStore();
  return new Set(Array.isArray(store[personId]) ? store[personId] : []);
};

/** Was this fact typed by the user? */
export const isOwnFact = (own: Set<string>, text: string): boolean => own.has(keyOf(text));

/** The user added a fact, or changed the wording of one of their own. */
export const markOwnFact = async (personId: string, text: string, replaces?: string): Promise<void> => {
  const store = await readStore();
  const list = new Set(store[personId] || []);
  if (replaces) list.delete(keyOf(replaces));
  list.add(keyOf(text));
  store[personId] = [...list];
  await writeStore(store).catch(() => {});
};

/** A fact was removed, or reworded when it was not the user's own. */
export const forgetFact = async (personId: string, text: string): Promise<void> => {
  const store = await readStore();
  store[personId] = (store[personId] || []).filter((t) => t !== keyOf(text));
  await writeStore(store).catch(() => {});
};

/** Deleting one person. */
export const clearFactSourcesFor = async (personId: string): Promise<void> => {
  const store = await readStore();
  delete store[personId];
  await writeStore(store).catch(() => {});
};

/** "Delete all my data". */
export const clearAllFactSources = async (): Promise<void> => {
  await storage.removeItem(FACT_SOURCES_KEY);
};
