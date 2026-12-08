// Notifications (spec 5.11, decision 17). The three switches that used to
// sit on Settings, with their labels, their permission prompts and their
// logic unchanged, and the same hint under them.
//
// Turning a reminder on asks for permission in context. If the phone has
// notifications blocked for Lovli, a dialog offers the phone's settings.
// After every change the local schedule is cancelled and rebuilt from the
// saved preferences.
import React, { useState } from "react";
import { Linking, Platform, ScrollView, StyleSheet, Text } from "react-native";
import { Dialog } from "@/src/components/Dialog";
import { GroupedList, ListRow } from "@/src/components/GroupedList";
import { Screen, useSidePadding } from "@/src/components/Screen";
import { Switch } from "@/src/components/Switch";
import { TitleBar } from "@/src/components/TitleBar";
import { useToast } from "@/src/context/ToastContext";
import { useLocalPrefs } from "@/src/hooks/useLocalPrefs";
import { ensureNotifPermission, resyncNotificationsFromStorage } from "@/src/utils/notifications";
import { colors, textStyles } from "@/src/theme";

type NotifKey = "notif_reminders" | "notif_checkin" | "notif_details";

const ROWS: { key: NotifKey; label: string; testID: string }[] = [
  { key: "notif_reminders", label: "Date & birthday reminders", testID: "toggle-reminders" },
  { key: "notif_checkin", label: "Weekly check-in from Lovli", testID: "toggle-checkin" },
  { key: "notif_details", label: "Show details in notifications", testID: "toggle-notif-details" },
];

export default function NotificationsScreen() {
  const side = useSidePadding();
  const toast = useToast();
  const { prefs, change } = useLocalPrefs();
  const [blockedOpen, setBlockedOpen] = useState(false);

  const toggle = async (key: NotifKey, next: boolean) => {
    // "Show details" changes what a notification says, not whether one is
    // sent, so it never asks for permission.
    if (next && key !== "notif_details" && Platform.OS !== "web") {
      const permission = await ensureNotifPermission();
      if (permission === "blocked") {
        setBlockedOpen(true);
        return;
      }
      if (permission === "denied") {
        toast.error("I need permission to remind you. Try again anytime.");
        return;
      }
    }
    await change({ [key]: next });
    resyncNotificationsFromStorage();
  };

  return (
    <Screen scroll={false} padding="none" contentStyle={styles.screen} testID="notifications-page">
      <TitleBar title="Notifications" backTestID="notifications-back" />
      <ScrollView
        style={styles.flex}
        contentContainerStyle={[styles.body, { paddingHorizontal: side }]}
        showsVerticalScrollIndicator={false}
      >
        <GroupedList>
          {ROWS.map((row) => (
            <ListRow
              key={row.key}
              title={row.label}
              right={
                <Switch
                  value={prefs[row.key]}
                  onValueChange={(next) => toggle(row.key, next)}
                  accessibilityLabel={row.label}
                  testID={row.testID}
                />
              }
            />
          ))}
        </GroupedList>
        <Text style={styles.hint}>
          Notifications stay discreet by default: no names, no details on your lock screen.
        </Text>
      </ScrollView>

      <Dialog
        visible={blockedOpen}
        title="Notifications are off for Lovli"
        body="Turn them on in your phone settings so I can remind you."
        confirmLabel="Open Settings"
        cancelLabel="Not now"
        onConfirm={() => {
          setBlockedOpen(false);
          Linking.openSettings().catch(() => {});
        }}
        onCancel={() => setBlockedOpen(false)}
        testID="notifications-blocked-dialog"
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: { gap: 0, maxWidth: undefined },
  flex: { flex: 1, width: "100%", maxWidth: 480, alignSelf: "center" },
  body: { paddingTop: 4, paddingBottom: 32 },
  hint: { ...textStyles.secondarySmall, color: colors.textSecondary, marginTop: 8 },
});
