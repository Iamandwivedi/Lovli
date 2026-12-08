// Birthdays that have passed move to their next real date (decision 21), so
// the reminder for one keeps working year after year without the user doing
// anything. The rule is `rolledTimeline` in people-logic. This file only
// carries it to the server, once per card in a session.
import { MemoryCard, patchMemoryCard } from "@/src/api/endpoints";
import { rolledTimeline } from "@/src/utils/people-logic";
import { resyncNotificationsFromStorage } from "@/src/utils/notifications";

const tried = new Set<string>();

/** Returns the cards with any passed birthday moved on. Never throws. */
export async function rollBirthdays(cards: MemoryCard[]): Promise<MemoryCard[]> {
  let changed = false;
  const next = await Promise.all(
    cards.map(async (card) => {
      const timeline = rolledTimeline(card.timeline);
      if (!timeline || tried.has(card.id)) return card;
      tried.add(card.id);
      try {
        const updated = await patchMemoryCard(card.id, { timeline });
        changed = true;
        return updated;
      } catch {
        return card; // the next session tries again
      }
    }),
  );
  if (changed) resyncNotificationsFromStorage();
  return changed ? next : cards;
}
