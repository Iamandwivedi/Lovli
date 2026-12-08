// Deleting one person: the card on the server, then everything this phone
// keeps about them, so nothing points at someone who is gone.
//
// The Ask Lovli conversations and the reply draft live in context, so the
// caller also runs `ask.forgetPerson(id)` and `draft.refresh()`.
import { deleteMemoryCard } from "@/src/api/endpoints";
import { ASK_PENDING_KEY } from "@/src/config/storage-keys";
import { clearFactSourcesFor } from "@/src/lib/fact-sources";
import { readNotesPrefs, writeNotesPrefs } from "@/src/lib/notes-prefs";
import { clearPendingGuessesFor } from "@/src/lib/pending-guesses";
import { forgetPersonLocally } from "@/src/lib/reply-local";
import { resyncNotificationsFromStorage } from "@/src/utils/notifications";
import { storage } from "@/src/utils/storage";

export async function deletePerson(id: string): Promise<void> {
  // The server first. If this fails nothing on the phone is touched.
  await deleteMemoryCard(id);

  // A handoff to Ask Lovli that was about them.
  try {
    const raw = await storage.getItem<string>(ASK_PENDING_KEY, "");
    if (raw && JSON.parse(raw)?.personId === id) await storage.removeItem(ASK_PENDING_KEY);
  } catch {
    await storage.removeItem(ASK_PENDING_KEY);
  }
  await clearPendingGuessesFor(id);
  await clearFactSourcesFor(id);
  await forgetPersonLocally(id);
  const notes = await readNotesPrefs();
  if (id in notes.per_person) {
    const { [id]: _gone, ...rest } = notes.per_person;
    await writeNotesPrefs({ ...notes, per_person: rest });
  }
  resyncNotificationsFromStorage(); // their reminders cancel too
}
