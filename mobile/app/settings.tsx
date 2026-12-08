// Profile and settings (spec 5.11, decisions 17 and 22). Reached from the
// avatar on Reply home.
//
// The account card, then five groups: Preferences, Subscription, Privacy,
// Support, and log out with delete account.
//
// What moved or went with the redesign:
//   The notification switches are on their own screen, Notifications.
//   "Your style" is a row on What Lovli keeps.
//   "Delete my memories" became "Delete my data", which opens What Lovli
//   keeps, where the delete flow lives.
//   "Default vibe" and "I'm dating" have no row any more. Their stored
//   values are untouched and are still sent with the rest of the preferences.
//   "Help and support" is left out until there is a support address.
//
// Kept as they were: log out, the delete account flow with its typed DELETE,
// the Face ID and app switcher switches, and every string in that flow.
import React, { useState } from "react";
import { Linking, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { getTimezone, patchSettings } from "@/src/api/endpoints";
import { extractErrorMessage } from "@/src/api/client";
import { Avatar } from "@/src/components/Avatar";
import { Badge } from "@/src/components/Badge";
import { Button } from "@/src/components/Button";
import { Card } from "@/src/components/Card";
import { GroupedList, ListRow } from "@/src/components/GroupedList";
import { Icon } from "@/src/components/Icon";
import { Input } from "@/src/components/Input";
import { Screen, useSidePadding } from "@/src/components/Screen";
import { SectionLabel } from "@/src/components/SectionLabel";
import { Sheet } from "@/src/components/Sheet";
import { Switch } from "@/src/components/Switch";
import { TitleBar } from "@/src/components/TitleBar";
import { LanguageSheet } from "@/src/components/reply/LanguageSheet";
import { languageLabel } from "@/src/constants/languages";
import { PRIVACY_URL, TERMS_URL } from "@/src/constants/links";
import { useAuth } from "@/src/context/AuthContext";
import { useReplyDraft } from "@/src/context/ReplyDraftContext";
import { useToast } from "@/src/context/ToastContext";
import { useLocalPrefs } from "@/src/hooks/useLocalPrefs";
import { haptic } from "@/src/lib/haptics";
import { applyAppSwitcherProtection } from "@/src/lib/screen-privacy";
import { planBadge, planStatusLine } from "@/src/utils/premium-logic";
import { colors, fontFor, fonts, textStyles } from "@/src/theme";

export default function SettingsScreen() {
  const router = useRouter();
  const side = useSidePadding();
  const { user, updateUser, logout, deleteAccount } = useAuth();
  const draft = useReplyDraft();
  const toast = useToast();
  const { prefs, change } = useLocalPrefs();

  const [languageOpen, setLanguageOpen] = useState(false);

  const [nameOpen, setNameOpen] = useState(false);
  const [nameText, setNameText] = useState("");
  const [savingName, setSavingName] = useState(false);

  const [accountOpen, setAccountOpen] = useState(false);
  const [accountText, setAccountText] = useState("");
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [accountError, setAccountError] = useState<string | null>(null);

  const name = (user?.name || "").trim();
  const isPremium = user?.plan === "pro";

  // ---- Name ----
  const openName = () => {
    setNameText(name);
    setNameOpen(true);
  };
  const cleanName = nameText.trim();
  const saveName = async () => {
    if (!cleanName || savingName) return;
    if (cleanName === name) {
      setNameOpen(false);
      return;
    }
    setSavingName(true);
    try {
      updateUser(await patchSettings({ name: cleanName, timezone: getTimezone() }));
      setNameOpen(false);
      haptic.success();
    } catch (err) {
      toast.error(extractErrorMessage(err, "Could not save."));
    } finally {
      setSavingName(false);
    }
  };

  // ---- Privacy switches ----
  const toggleFaceId = async (next: boolean) => {
    if (next && Platform.OS === "web") toast.success("Saved. Face ID arms on your phone.");
    await change({ face_id: next });
  };
  const toggleAppSwitcher = async (next: boolean) => {
    haptic.selection();
    await change({ app_switcher_blur: next });
    applyAppSwitcherProtection(next);
  };

  // ---- Leaving the session ----
  // Settings sits on top of the tabs, so a bare replace would leave them in
  // the stack, one back swipe away from a signed out shell of the old account.
  const leaveTo = (href: "/login" | "/welcome") => {
    if (router.canDismiss()) router.dismissAll();
    router.replace(href);
  };

  const closeAccount = () => {
    if (deletingAccount) return;
    setAccountOpen(false);
    setAccountText("");
    setAccountError(null);
  };
  const typedDelete = accountText.trim().toUpperCase() === "DELETE";
  const deleteMyAccount = async () => {
    if (!typedDelete || deletingAccount) return;
    setDeletingAccount(true);
    setAccountError(null);
    try {
      await deleteAccount();
    } catch {
      // The account is untouched and the user is still signed in. The sheet
      // stays open with DELETE still typed, so trying again is one tap. The
      // message goes inside the sheet: a toast draws in the window under it,
      // where the sheet would hide it.
      setAccountError("Could not delete your account. Try again.");
      setDeletingAccount(false);
      return;
    }
    setAccountOpen(false);
    setAccountText("");
    setDeletingAccount(false);
    leaveTo("/welcome");
    toast.success("Your account is deleted.");
  };

  const open = (url: string) => Linking.openURL(url).catch(() => {});

  return (
    <Screen scroll={false} padding="none" contentStyle={styles.screen} testID="settings-page">
      <TitleBar title="Settings" backTestID="settings-back" />
      <ScrollView
        style={styles.flex}
        contentContainerStyle={[styles.body, { paddingHorizontal: side }]}
        showsVerticalScrollIndicator={false}
      >
        <Card testID="settings-account-row">
          <View style={styles.account}>
            <Avatar name={name || user?.email} self size={48} />
            <View style={styles.accountTexts}>
              {name ? (
                <Text style={[styles.accountName, { fontFamily: fontFor(name, "bold") }]} numberOfLines={1}>
                  {name}
                </Text>
              ) : null}
              <Text style={styles.accountEmail} numberOfLines={1}>
                {user?.email || ""}
              </Text>
            </View>
            <Badge label={planBadge(user?.plan)} variant="neutral" style={styles.badge} testID="settings-plan-badge" />
          </View>
        </Card>

        <View style={styles.section}>
          <SectionLabel>Preferences</SectionLabel>
          <GroupedList>
            <ListRow title="Name" value={name} onPress={openName} testID="settings-row-name" />
            <ListRow
              title="Reply language"
              value={languageLabel(draft.language)}
              onPress={() => setLanguageOpen(true)}
              testID="settings-row-language"
            />
            <ListRow
              title="Notifications"
              onPress={() => router.push("/settings/notifications")}
              testID="settings-row-notifications"
            />
          </GroupedList>
        </View>

        <View style={styles.section}>
          <SectionLabel>Subscription</SectionLabel>
          <GroupedList>
            <ListRow
              title="Lovli Premium"
              subtitle={planStatusLine(user?.plan)}
              onPress={
                isPremium ? undefined : () => router.push({ pathname: "/paywall", params: { source: "settings" } })
              }
              testID="settings-row-premium"
            />
            <ListRow
              title="Restore purchases"
              chevron={false}
              onPress={() => toast.show("Nothing to restore yet.")}
              testID="settings-restore"
            />
          </GroupedList>
        </View>

        <View style={styles.section}>
          <SectionLabel>Privacy</SectionLabel>
          <GroupedList>
            <ListRow
              title="What Lovli keeps"
              subtitle="See and control what's saved"
              onPress={() => router.push("/settings/privacy")}
              testID="settings-row-privacy"
            />
            <ListRow
              title="Lock with Face ID"
              right={
                <Switch
                  value={prefs.face_id}
                  onValueChange={toggleFaceId}
                  accessibilityLabel="Lock with Face ID"
                  testID="toggle-faceid"
                />
              }
            />
            <ListRow
              title="Hide chats in app switcher"
              right={
                <Switch
                  value={prefs.app_switcher_blur}
                  onValueChange={toggleAppSwitcher}
                  accessibilityLabel="Hide chats in app switcher"
                  testID="toggle-app-switcher"
                />
              }
            />
            <ListRow
              title="People notes"
              onPress={() => router.dismissTo("/(tabs)/memory")}
              testID="settings-row-people"
            />
            <ListRow
              title="Delete my data"
              onPress={() => router.push("/settings/privacy")}
              testID="settings-row-delete"
            />
          </GroupedList>
          <Text style={styles.hint}>
            Hiding chats blurs Lovli in the app switcher so a glance at your recents shows nothing.
          </Text>
        </View>

        <View style={styles.section}>
          <SectionLabel>Support</SectionLabel>
          <GroupedList>
            <ListRow title="Terms" onPress={() => open(TERMS_URL)} testID="settings-row-terms" />
            <ListRow title="Privacy policy" onPress={() => open(PRIVACY_URL)} testID="settings-row-privacy-policy" />
          </GroupedList>
        </View>

        <View style={styles.section}>
          <GroupedList>
            <ListRow
              title="Log out"
              icon="log-out"
              chevron={false}
              onPress={async () => {
                await logout();
                leaveTo("/login");
              }}
              testID="settings-logout-button"
            />
            <ListRow
              title="Delete account"
              icon="trash"
              destructive
              chevron={false}
              onPress={() => setAccountOpen(true)}
              testID="settings-row-delete-account"
            />
          </GroupedList>
        </View>
      </ScrollView>

      <LanguageSheet
        visible={languageOpen}
        onClose={() => setLanguageOpen(false)}
        value={draft.language}
        onChange={draft.setLanguage}
      />

      <Sheet visible={nameOpen} onClose={() => !savingName && setNameOpen(false)} title="Name" testID="settings-name-sheet">
        <Input
          label="What should I call you?"
          value={nameText}
          onChangeText={setNameText}
          autoCapitalize="words"
          autoCorrect={false}
          autoComplete="name"
          textContentType="givenName"
          maxLength={40}
          returnKeyType="done"
          onSubmitEditing={saveName}
          editable={!savingName}
          inputTestID="settings-name-input"
        />
        <Button
          label="Save"
          onPress={saveName}
          disabled={!cleanName}
          loading={savingName}
          style={styles.sheetButton}
          testID="settings-name-save"
        />
      </Sheet>

      <Sheet visible={accountOpen} onClose={closeAccount} title="Delete your account?" testID="delete-account-sheet">
        <Text style={styles.sheetBody}>
          Your account, every person, saved result and chat thread are removed for good. This cannot be undone. Type
          DELETE to confirm.
        </Text>
        <Input
          value={accountText}
          onChangeText={setAccountText}
          placeholder="DELETE"
          autoCapitalize="characters"
          autoCorrect={false}
          editable={!deletingAccount}
          accessibilityLabel="Type DELETE to confirm"
          containerStyle={styles.sheetInput}
          inputTestID="delete-account-input"
        />
        {accountError ? (
          <View style={styles.sheetError} accessibilityRole="alert" accessibilityLiveRegion="polite">
            <Icon name="alert-triangle" size={15} color={colors.negative} />
            <Text style={styles.sheetErrorText} testID="delete-account-sheet-error">
              {accountError}
            </Text>
          </View>
        ) : null}
        <Button
          label="Delete account"
          variant="destructiveFilled"
          onPress={deleteMyAccount}
          disabled={!typedDelete}
          loading={deletingAccount}
          style={styles.sheetButton}
          testID="delete-account-button"
        />
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: { gap: 0, maxWidth: undefined },
  flex: { flex: 1, width: "100%", maxWidth: 480, alignSelf: "center" },
  body: { paddingTop: 4, paddingBottom: 32 },
  account: { flexDirection: "row", alignItems: "center", gap: 12 },
  accountTexts: { flex: 1, minWidth: 0 },
  // The badge sits on the row's centre line, as drawn.
  badge: { alignSelf: "center" },
  accountName: { fontSize: 17, lineHeight: 23, color: colors.text },
  accountEmail: { ...textStyles.secondary, color: colors.textSecondary },
  section: { marginTop: 20 },
  hint: { ...textStyles.secondarySmall, color: colors.textSecondary, marginTop: 8 },
  sheetBody: { fontFamily: fonts.regular, fontSize: 14.5, lineHeight: 21.75, color: colors.textSecondary },
  sheetInput: { marginTop: 16 },
  sheetError: { flexDirection: "row", alignItems: "flex-start", gap: 6, marginTop: 10 },
  sheetErrorText: { flex: 1, fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18, color: colors.negative },
  sheetButton: { marginTop: 16 },
});
