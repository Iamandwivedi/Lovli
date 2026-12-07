// "Delete all my data": every person, saved reply and result, the learned
// style and the Ask Lovli thread, on the server and on this phone. The
// account itself stays. One function, so every entry point removes exactly
// the same things.
import {
  deleteAllGenerations,
  deleteAskThread,
  deleteLearnedMemory,
  deleteMemoryCard,
  listMemoryCards,
} from "@/src/api/endpoints";
import { ASK_PENDING_KEY } from "@/src/config/storage-keys";
import { askStore } from "@/src/lib/ask-conversations";
import { clearAllFactSources } from "@/src/lib/fact-sources";
import { readNotesPrefs, writeNotesPrefs } from "@/src/lib/notes-prefs";
import { clearAllPendingGuesses } from "@/src/lib/pending-guesses";
import { forgetPeopleLocally } from "@/src/lib/reply-local";
import { resyncNotificationsFromStorage } from "@/src/utils/notifications";
import { storage } from "@/src/utils/storage";

export async function deleteAllSavedData(): Promise<void> {
  const cards = await listMemoryCards();
  for (const card of cards) await deleteMemoryCard(card.id);
  await deleteAllGenerations();
  // The learned style goes too: the two resets must never drift apart.
  await deleteLearnedMemory();
  // The Ask Lovli thread lives on the server, so clearing it here alone
  // would bring it straight back at the next sign in.
  await deleteAskThread();
  await askStore.clear(); // every conversation kept on this phone
  await storage.removeItem(ASK_PENDING_KEY);
  // What this phone remembers about the people who are now gone.
  await clearAllPendingGuesses();
  await clearAllFactSources();
  await forgetPeopleLocally();
  const notes = await readNotesPrefs();
  await writeNotesPrefs({ ...notes, per_person: {} });
  resyncNotificationsFromStorage(); // no people, so their reminders go too
}
