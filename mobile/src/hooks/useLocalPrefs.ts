// The preferences kept on the phone (notifications, Face ID, hiding chats in
// the app switcher, and two values no screen edits any more: the default vibe
// and "I'm dating"). Settings and Notifications both read and change them
// through this hook.
//
// A change is saved on the phone at once, so the notification scheduler and
// the app lock see it straight away, and to the account in the background.
// The whole bag is always written back, so a value with no row of its own is
// never dropped.
import { useCallback, useRef, useState } from "react";
import { useFocusEffect } from "expo-router";
import { DEFAULT_PREFS, LocalPrefs, readLocalPrefs, savePrefs } from "@/src/lib/user-prefs";

export function useLocalPrefs() {
  const [prefs, setPrefs] = useState<LocalPrefs>(DEFAULT_PREFS);
  const latest = useRef(prefs);

  // Read again whenever the screen comes back into view: the other screen
  // may have changed something.
  useFocusEffect(
    useCallback(() => {
      let live = true;
      readLocalPrefs().then((stored) => {
        if (!live) return;
        latest.current = stored;
        setPrefs(stored);
      });
      return () => {
        live = false;
      };
    }, []),
  );

  const change = useCallback(async (changed: Partial<LocalPrefs>) => {
    const next = { ...latest.current, ...changed };
    latest.current = next;
    setPrefs(next);
    await savePrefs(next, changed);
  }, []);

  return { prefs, change };
}
