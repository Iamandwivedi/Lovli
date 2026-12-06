// Settings — V3 dark glass. Reached from the Reply Home avatar.
// Face ID + notification toggles are PREFERENCE-ONLY for now (stored locally,
// wired to native auth / push in a later build).
import React, { useEffect, useState } from "react";
import {
  Alert, KeyboardAvoidingView, Linking, Modal, Platform, Pressable, StyleSheet, Text, TextInput, View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { Screen } from "@/src/components/Screen";
import { useAuth } from "@/src/context/AuthContext";
import { useToast } from "@/src/context/ToastContext";
import { extractErrorMessage } from "@/src/api/client";
import {
  Language, Vibe, getTimezone, listMemoryCards, deleteMemoryCard, deleteAllGenerations,
  deleteLearnedMemory, deleteAskThread, patchSettings,
} from "@/src/api/endpoints";
import { flags } from "@/src/config/flags";
import { haptic } from "@/src/lib/haptics";
import { applyAppSwitcherProtection } from "@/src/lib/screen-privacy";
import { savePrefs as persistPrefs } from "@/src/lib/user-prefs";
import { PrivacySheet } from "@/src/components/PrivacySheet";
import { storage } from "@/src/utils/storage";
import { ensureNotifPermission, resyncNotificationsFromStorage } from "@/src/utils/notifications";
import { ASK_PENDING_KEY, ASK_THREAD_KEY, PREFS_KEY } from "@/src/config/storage-keys";
import { colors, radii, typography } from "@/src/theme";

const LANGUAGES: Language[] = ["English", "Hinglish", "Hindi + English mixed"];
const VIBES: Vibe[] = ["Playful", "Flirty", "Sincere", "Respectful", "Confident"];
const DATING = ["Women", "Men", "Everyone"];

type Prefs = {
  default_vibe: Vibe;
  dating: string;
  notif_reminders: boolean;
  notif_checkin: boolean;
  notif_details: boolean; // discreet by default — no names on the lock screen
  face_id: boolean;
  app_switcher_blur: boolean; // research §11 — hide chats in the app switcher
};
const DEFAULT_PREFS: Prefs = {
  default_vibe: "Playful", dating: "Women",
  notif_reminders: true, notif_checkin: false, notif_details: false, face_id: false,
  app_switcher_blur: true,
};

export default function SettingsScreen() {
  const router = useRouter();
  const { user, updateUser, logout, deleteAccount } = useAuth();
  const toast = useToast();
  const [prefs, setPrefs] = useState<Prefs>(DEFAULT_PREFS);
  const [picker, setPicker] = useState<null | "language" | "vibe" | "dating">(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [memoriesDeleteError, setMemoriesDeleteError] = useState<string | null>(null);
  // Account deletion has its own sheet state: typing DELETE for one must never
  // arm the other.
  const [accountConfirmOpen, setAccountConfirmOpen] = useState(false);
  const [accountConfirmText, setAccountConfirmText] = useState("");
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [accountDeleteError, setAccountDeleteError] = useState<string | null>(null);

  const language = (user?.language_preference as Language) || "Hinglish";
  const isPro = user?.plan === "pro";

  useEffect(() => {
    storage.getItem<string>(PREFS_KEY, "").then((raw) => {
      if (raw) try { setPrefs({ ...DEFAULT_PREFS, ...JSON.parse(raw) }); } catch { /* keep defaults */ }
    });
  }, []);

  // Local write is immediate (native notification + app-lock readers pick it up
  // straight away); the cloud copy is what survives a reinstall.
  const savePrefs = async (next: Prefs, changed?: Partial<Prefs>) => {
    setPrefs(next);
    await persistPrefs(next, changed);
  };

  // Notification toggles: contextual permission ask on turning ON (native),
  // then cancel-all-and-reschedule from the freshly saved prefs.
  const toggleNotif = async (key: "notif_reminders" | "notif_checkin" | "notif_details") => {
    const turningOn = !prefs[key];
    if (turningOn && key !== "notif_details" && Platform.OS !== "web") {
      const perm = await ensureNotifPermission();
      if (perm === "blocked") {
        Alert.alert(
          "Notifications are off for Lovli",
          "Turn them on in your phone settings so I can remind you.",
          [
            { text: "Not now", style: "cancel" },
            { text: "Open Settings", onPress: () => Linking.openSettings() },
          ],
        );
        return;
      }
      if (perm === "denied") {
        toast.error("I need permission to remind you. Try again anytime.");
        return;
      }
    }
    await savePrefs({ ...prefs, [key]: turningOn }, { [key]: turningOn });
    resyncNotificationsFromStorage();
  };

  const toggleAppSwitcherBlur = async () => {
    const next = !prefs.app_switcher_blur;
    haptic.selection();
    await savePrefs({ ...prefs, app_switcher_blur: next }, {});
    applyAppSwitcherProtection(next);
  };

  const toggleFaceId = async () => {
    const turningOn = !prefs.face_id;
    if (turningOn && Platform.OS === "web") {
      toast.success("Saved. Face ID arms on your phone.");
    }
    await savePrefs({ ...prefs, face_id: turningOn }, { face_id: turningOn });
  };

  const setLanguage = async (l: Language) => {
    try {
      const updated = await patchSettings({ language_preference: l, timezone: getTimezone() });
      updateUser(updated);
    } catch (err) {
      toast.error(extractErrorMessage(err, "Could not save."));
    }
  };

  const deleteMemories = async () => {
    if (confirmText.trim().toUpperCase() !== "DELETE") return;
    setDeleting(true);
    setMemoriesDeleteError(null);
    try {
      const cards = await listMemoryCards();
      for (const c of cards) await deleteMemoryCard(c.id);
      await deleteAllGenerations(); // wipes stored results (RECENT strip)
      // PR-M4: learned style memory goes too — resets must never diverge.
      await deleteLearnedMemory();
      // The Ask Lovli thread now lives server-side, so clearing it locally is
      // not enough — it would come straight back on the next sign-in.
      await deleteAskThread();
      await storage.removeItem(ASK_THREAD_KEY);
      await storage.removeItem(ASK_PENDING_KEY);
      resyncNotificationsFromStorage(); // cards are gone → reminders cancel too
      setConfirmOpen(false);
      setConfirmText("");
      toast.success("Gone. Every memory, wiped clean.");
    } catch (err) {
      // Inside the sheet, like account deletion: a toast renders in the
      // window below the Modal, where the sheet hides it.
      setMemoriesDeleteError(extractErrorMessage(err, "Could not delete everything."));
    } finally {
      setDeleting(false);
    }
  };

  // Leaving a session, by logout or by account deletion. Settings sits on top
  // of the tabs, so a bare replace would leave them in the stack, one back
  // swipe away from a signed out shell of the old account.
  const leaveTo = (href: "/login" | "/welcome") => {
    if (router.canDismiss()) router.dismissAll();
    router.replace(href);
  };

  const closeAccountConfirm = () => {
    setAccountConfirmOpen(false);
    setAccountConfirmText("");
    setAccountDeleteError(null);
  };

  const deleteMyAccount = async () => {
    if (accountConfirmText.trim().toUpperCase() !== "DELETE" || deletingAccount) return;
    setDeletingAccount(true);
    setAccountDeleteError(null);
    try {
      await deleteAccount();
    } catch {
      // The account is untouched and the user is still signed in. The sheet
      // stays open with DELETE still typed, so trying again is one tap. The
      // message goes inside the sheet: a toast renders in the window below
      // the Modal, where the sheet hides it.
      setAccountDeleteError("Could not delete your account. Try again.");
      setDeletingAccount(false);
      return;
    }
    closeAccountConfirm();
    setDeletingAccount(false);
    leaveTo("/welcome");
    toast.success("Your account is deleted.");
  };

  const pickerOptions = picker === "language" ? LANGUAGES : picker === "vibe" ? VIBES : DATING;
  const pickerValue = picker === "language" ? language : picker === "vibe" ? prefs.default_vibe : prefs.dating;
  const onPick = (v: string) => {
    if (picker === "language") setLanguage(v as Language);
    else if (picker === "vibe")
      savePrefs({ ...prefs, default_vibe: v as Vibe }, { default_vibe: v as Vibe });
    else if (picker === "dating") savePrefs({ ...prefs, dating: v }, { dating: v });
    setPicker(null);
  };

  return (
    <Screen testID="settings-page">
      <View style={styles.backHeader}>
        <Pressable onPress={() => router.back()} hitSlop={12} testID="settings-back">
          <Ionicons name="chevron-back" size={22} color={colors.text} />
        </Pressable>
        <Text style={styles.backTitle}>Settings</Text>
      </View>

      {/* ACCOUNT */}
      <Text style={styles.sectionLabel}>ACCOUNT</Text>
      <Pressable
        style={styles.card}
        onPress={() => !isPro && router.push({ pathname: "/paywall", params: { source: "settings" } })}
        testID="settings-account-row"
      >
        <View style={styles.row}>
          <LinearGradient
            colors={[colors.gradientStart, colors.gradientEnd]}
            start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.avatar}
          >
            <Text style={styles.avatarText}>{(user?.email || "L").charAt(0).toUpperCase()}</Text>
          </LinearGradient>
          <Text style={styles.email} numberOfLines={1}>{user?.email || ""}</Text>
          {isPro ? (
            <View style={styles.proBadge}><Text style={styles.proBadgeText}>PREMIUM</Text></View>
          ) : (
            <Text style={styles.chevron}>›</Text>
          )}
        </View>
      </Pressable>

      {/* PREFERENCES */}
      <Text style={styles.sectionLabel}>PREFERENCES</Text>
      <View style={styles.card}>
        <ValueRow label="Default language" value={language} onPress={() => setPicker("language")} testID="settings-row-language" />
        <View style={styles.divider} />
        <ValueRow label="Default vibe" value={prefs.default_vibe} onPress={() => setPicker("vibe")} testID="settings-row-vibe" />
        <View style={styles.divider} />
        <ValueRow label="I'm dating" value={prefs.dating} onPress={() => setPicker("dating")} testID="settings-row-dating" />
      </View>

      {/* WHAT LOVLI'S LEARNED (PR-M6) */}
      {flags.MEMORY_UI_ENABLED ? (
        <>
          <Text style={styles.sectionLabel}>{"WHAT LOVLI'S LEARNED"}</Text>
          <View style={styles.card}>
            <ValueRow
              label="Your style"
              value=""
              onPress={() => router.push("/settings/learned")}
              testID="settings-row-learned"
            />
          </View>
        </>
      ) : null}

      {/* NOTIFICATIONS */}
      <Text style={styles.sectionLabel}>NOTIFICATIONS</Text>
      <View style={styles.card}>
        <ToggleRow label="Date & birthday reminders" value={prefs.notif_reminders}
          onToggle={() => toggleNotif("notif_reminders")} testID="toggle-reminders" />
        <View style={styles.divider} />
        <ToggleRow label="Weekly check-in from Lovli" value={prefs.notif_checkin}
          onToggle={() => toggleNotif("notif_checkin")} testID="toggle-checkin" />
        <View style={styles.divider} />
        <ToggleRow label="Show details in notifications" value={prefs.notif_details}
          onToggle={() => toggleNotif("notif_details")} testID="toggle-notif-details" />
      </View>
      <Text style={styles.sectionHint}>
        Notifications stay discreet by default: no names, no details on your lock screen.
      </Text>

      {/* PRIVACY */}
      <Text style={styles.sectionLabel}>PRIVACY</Text>
      <View style={styles.card}>
        <ToggleRow label="Lock with Face ID" value={prefs.face_id}
          onToggle={toggleFaceId} testID="toggle-faceid" />
        <View style={styles.divider} />
        <ToggleRow label="Hide chats in app switcher" value={prefs.app_switcher_blur}
          onToggle={toggleAppSwitcherBlur} testID="toggle-app-switcher" />
        <View style={styles.divider} />
        <ValueRow label="How Lovli handles your chats" value="" onPress={() => setPrivacyOpen(true)} testID="settings-row-privacy" />
        <View style={styles.divider} />
        <ValueRow label="Delete my memories" value="" destructive onPress={() => setConfirmOpen(true)} testID="settings-row-delete" />
        <View style={styles.divider} />
        <ValueRow label="Delete my account" value="" destructive onPress={() => setAccountConfirmOpen(true)} testID="settings-row-delete-account" />
      </View>
      <Text style={styles.sectionHint}>
        Hiding chats blurs Lovli in the app switcher so a glance at your recents shows nothing.
      </Text>

      {/* Footer */}
      <View style={[styles.card, { marginBottom: 32 }]}>
        <Pressable style={styles.footerRow} onPress={() => toast.success("Nothing to restore yet. Payments open soon.")} testID="settings-restore">
          <Text style={styles.restoreText}>Restore purchases</Text>
        </Pressable>
        <View style={styles.divider} />
        <Pressable
          style={styles.footerRow}
          onPress={async () => { await logout(); leaveTo("/login"); }}
          testID="settings-logout-button"
        >
          <Text style={styles.logoutText}>Log out</Text>
        </Pressable>
      </View>

      {/* Picker sheet */}
      <Modal visible={picker !== null} transparent animationType="slide" onRequestClose={() => setPicker(null)}>
        <Pressable style={styles.scrim} onPress={() => setPicker(null)} />
        <View style={styles.sheet} testID="settings-picker-sheet">
          {pickerOptions.map((o) => (
            <Pressable key={o} onPress={() => onPick(o)} style={[styles.option, pickerValue === o && styles.optionSelected]} testID={`picker-${o}`}>
              <Text style={[styles.optionText, pickerValue === o && styles.optionTextSelected]}>{o}</Text>
              {pickerValue === o ? (
                <View style={styles.check}><Ionicons name="checkmark" size={13} color={colors.ctaText} /></View>
              ) : null}
            </Pressable>
          ))}
        </View>
      </Modal>

      <PrivacySheet visible={privacyOpen} onClose={() => setPrivacyOpen(false)} />

      {/* Delete memories confirm */}
      <ConfirmDeleteSheet
        visible={confirmOpen}
        onClose={() => { setConfirmOpen(false); setMemoriesDeleteError(null); }}
        title="Delete every memory?"
        body="Every person, timeline, saved result, and our chat thread: gone for good. Type DELETE to confirm."
        value={confirmText}
        onChangeText={setConfirmText}
        onConfirm={deleteMemories}
        busy={deleting}
        error={memoriesDeleteError}
        cta="Delete everything"
        sheetTestID="delete-confirm-sheet"
        inputTestID="delete-confirm-input"
        buttonTestID="delete-confirm-button"
      />

      {/* Delete account confirm */}
      <ConfirmDeleteSheet
        visible={accountConfirmOpen}
        onClose={closeAccountConfirm}
        title="Delete your account?"
        body="Your account, every person, saved result and chat thread are removed for good. This cannot be undone. Type DELETE to confirm."
        value={accountConfirmText}
        onChangeText={setAccountConfirmText}
        onConfirm={deleteMyAccount}
        busy={deletingAccount}
        error={accountDeleteError}
        cta="Delete account"
        sheetTestID="delete-account-sheet"
        inputTestID="delete-account-input"
        buttonTestID="delete-account-button"
      />
    </Screen>
  );
}

const ValueRow: React.FC<{
  label: string; value: string; onPress: () => void; testID?: string;
  /** Rows that destroy data read in the warning colour. */
  destructive?: boolean;
}> = ({ label, value, onPress, testID, destructive }) => (
  <Pressable style={styles.valueRow} onPress={onPress} testID={testID}>
    <Text style={[styles.rowLabel, destructive && styles.rowLabelDestructive]}>{label}</Text>
    <View style={styles.valueRight}>
      {value ? <Text style={styles.value}>{value}</Text> : null}
      <Text style={styles.chevron}>›</Text>
    </View>
  </Pressable>
);

// Bottom sheet for the two destructive actions. Nothing is armed until the
// user types DELETE, and the sheet cannot be dismissed while the request runs.
const ConfirmDeleteSheet: React.FC<{
  visible: boolean;
  onClose: () => void;
  title: string;
  body: string;
  value: string;
  onChangeText: (text: string) => void;
  onConfirm: () => void;
  busy: boolean;
  /** Shown inside the sheet, above the button, when the last attempt failed. */
  error?: string | null;
  cta: string;
  sheetTestID: string;
  inputTestID: string;
  buttonTestID: string;
}> = ({
  visible, onClose, title, body, value, onChangeText, onConfirm, busy, error, cta,
  sheetTestID, inputTestID, buttonTestID,
}) => {
  const blocked = value.trim().toUpperCase() !== "DELETE" || busy;
  const close = () => { if (!busy) onClose(); };
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={close}>
      {/* A Modal is its own window, so the Screen's keyboard handling does not
          reach it. Without this the keyboard covers the whole sheet and the
          user types DELETE blind. */}
      <KeyboardAvoidingView
        style={styles.sheetHost}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <Pressable style={styles.scrim} onPress={close} />
        <View style={styles.sheet} testID={sheetTestID}>
          <Text style={styles.sheetTitle}>{title}</Text>
          <Text style={styles.sheetSub}>{body}</Text>
          <TextInput
            value={value} onChangeText={onChangeText} placeholder="DELETE"
            placeholderTextColor={colors.textFaint} autoCapitalize="characters"
            autoCorrect={false} editable={!busy}
            style={styles.confirmInput} testID={inputTestID}
          />
          {error ? (
            <Text
              style={styles.sheetError}
              accessibilityRole="alert"
              accessibilityLiveRegion="polite"
              testID={`${sheetTestID}-error`}
            >
              {error}
            </Text>
          ) : null}
          <Pressable
            onPress={onConfirm}
            disabled={blocked}
            accessibilityRole="button"
            accessibilityState={{ disabled: blocked, busy }}
            style={[styles.deleteCta, blocked && { opacity: 0.45 }]}
            testID={buttonTestID}
          >
            <Text style={styles.deleteCtaText}>{busy ? "Deleting…" : cta}</Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

// V3 toggle: glass pill, lavender on, faint off.
const ToggleRow: React.FC<{ label: string; value: boolean; onToggle: () => void; testID?: string }> = ({ label, value, onToggle, testID }) => (
  <Pressable style={styles.valueRow} onPress={onToggle} testID={testID} accessibilityRole="switch" accessibilityState={{ checked: value }}>
    <Text style={styles.rowLabel}>{label}</Text>
    <View style={[styles.toggle, value ? styles.toggleOn : styles.toggleOff]}>
      <View style={[styles.knob, value ? styles.knobOn : styles.knobOff]} />
    </View>
  </Pressable>
);

const styles = StyleSheet.create({
  backHeader: { flexDirection: "row", alignItems: "center", gap: 14, marginTop: 8, marginBottom: 6 },
  backTitle: { fontFamily: typography.fonts.displayBold, fontSize: 22, letterSpacing: 0, color: colors.text },
  sectionLabel: {
    fontFamily: typography.fonts.bodyBold, fontSize: 12, letterSpacing: 1.2,
    textTransform: "uppercase", color: colors.textFaint, marginTop: 8,
  },
  sectionHint: {
    ...typography.body.caption, fontSize: 12, color: colors.textFaint,
    marginTop: -6, paddingHorizontal: 4,
  },
  card: { backgroundColor: colors.surfaceSoft, borderWidth: 1, borderColor: "rgba(255,255,255,0.09)", borderRadius: 18, paddingHorizontal: 17 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 13 },
  avatar: { width: 32, height: 32, borderRadius: 999, alignItems: "center", justifyContent: "center" },
  avatarText: { fontFamily: typography.fonts.bodyBold, fontSize: 13, color: colors.ctaText },
  email: { ...typography.body.bodySemibold, fontSize: 14, color: colors.text, flex: 1 },
  proBadge: { backgroundColor: "rgba(217,169,110,0.12)", borderWidth: 1, borderColor: "rgba(217,169,110,0.32)", borderRadius: radii.pill, paddingHorizontal: 9, paddingVertical: 3 },
  proBadgeText: { fontFamily: typography.fonts.bodyBold, fontSize: 10.5, color: colors.amber },
  valueRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 13 },
  rowLabel: { ...typography.body.bodySemibold, fontSize: 14, color: colors.textSoft },
  rowLabelDestructive: { color: colors.pink },
  valueRight: { flexDirection: "row", alignItems: "center", gap: 8 },
  value: { ...typography.body.bodySemibold, fontSize: 13, color: colors.lavenderText },
  chevron: { color: colors.textDim, fontSize: 19 },
  divider: { height: 1, backgroundColor: colors.divider },
  toggle: { width: 42, height: 25, borderRadius: 999, justifyContent: "center", paddingHorizontal: 3 },
  toggleOn: {
    backgroundColor: "rgba(167,139,250,0.35)",
    borderWidth: 1,
    borderColor: "rgba(167,139,250,0.50)",
    shadowColor: "#A78BFA", shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0.5, shadowRadius: 10, elevation: 3,
  },
  toggleOff: { backgroundColor: "rgba(255,255,255,0.06)", borderWidth: 1, borderColor: colors.hairline },
  knob: { width: 19, height: 19, borderRadius: 999 },
  knobOn: { backgroundColor: "#FFFFFF", alignSelf: "flex-end" },
  knobOff: { backgroundColor: colors.textFaint, alignSelf: "flex-start" },
  footerRow: { paddingVertical: 14, alignItems: "flex-start" },
  restoreText: { ...typography.body.bodySemibold, fontSize: 14, color: colors.lavenderText },
  logoutText: { ...typography.body.bodySemibold, fontSize: 14, color: colors.pink },
  scrim: { flex: 1, backgroundColor: colors.scrim },
  sheetHost: { flex: 1 },
  sheetError: { ...typography.body.bodySemibold, fontSize: 13.5, lineHeight: 19, color: colors.danger },
  sheet: {
    backgroundColor: colors.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24,
    borderWidth: 1, borderColor: colors.hairline, padding: 22, paddingBottom: 34, gap: 10,
  },
  sheetTitle: { fontFamily: typography.fonts.displaySemibold, fontSize: 20, color: colors.text },
  sheetSub: { ...typography.body.base, fontSize: 13.5, lineHeight: 19, color: colors.textMuted, marginBottom: 4 },
  option: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    backgroundColor: colors.surfaceSoft, borderWidth: 1, borderColor: "rgba(255,255,255,0.09)",
    borderRadius: 16, paddingVertical: 14, paddingHorizontal: 17,
  },
  optionSelected: { backgroundColor: "rgba(167,139,250,0.09)", borderWidth: 1.5, borderColor: "rgba(167,139,250,0.34)" },
  optionText: { ...typography.body.bodySemibold, fontSize: 14.5, color: colors.textSoft },
  optionTextSelected: { ...typography.body.bodyBold, color: colors.text },
  check: { width: 21, height: 21, borderRadius: 999, backgroundColor: colors.lavender, alignItems: "center", justifyContent: "center" },
  confirmInput: {
    backgroundColor: colors.surface, borderWidth: 1, borderColor: "rgba(224,102,122,0.4)",
    borderRadius: radii.input, paddingVertical: 13, paddingHorizontal: 15,
    ...typography.body.bodySemibold, fontSize: 15, color: colors.text, letterSpacing: 1,
  },
  deleteCta: {
    backgroundColor: colors.redFlag, borderRadius: radii.pill, alignItems: "center", paddingVertical: 15, marginTop: 4,
  },
  // Dark ink on the pale rose fill: about 9.6:1. White on it was about 2.1:1,
  // well under the 4.5:1 AA needs.
  deleteCtaText: { ...typography.body.bodyBold, fontSize: 15, color: colors.ctaText },
});
