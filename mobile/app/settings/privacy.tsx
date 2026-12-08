// What Lovli keeps (spec 5.12). Each kind of thing the user shares, what it
// is used for and how long it is kept, then the controls and the two delete
// actions. Reply home and the tool screens link here.
//
// The retention lines come from src/constants/retention.ts and nowhere else.
// "Keep my reply history" is not shown: the backend cannot stop storing
// generations yet, and a switch that does nothing would be a false promise.
import React, { useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { deleteAllGenerations } from "@/src/api/endpoints";
import { AI_CONSENT } from "@/src/constants/ai-consent";
import { useAiConsent } from "@/src/hooks/useAiConsent";
import { answerAiConsent } from "@/src/lib/ai-consent";
import { canSendToModel } from "@/src/utils/consent-logic";
import { extractErrorMessage } from "@/src/api/client";
import { Button } from "@/src/components/Button";
import { Card } from "@/src/components/Card";
import { Dialog } from "@/src/components/Dialog";
import { GroupedList, ListRow } from "@/src/components/GroupedList";
import { Icon } from "@/src/components/Icon";
import { Input } from "@/src/components/Input";
import { Screen, useSidePadding } from "@/src/components/Screen";
import { SectionLabel } from "@/src/components/SectionLabel";
import { Sheet } from "@/src/components/Sheet";
import { Switch } from "@/src/components/Switch";
import { TitleBar } from "@/src/components/TitleBar";
import { RETENTION_BLOCKS, RETENTION_FOOTNOTE } from "@/src/constants/retention";
import { useReplyDraft } from "@/src/context/ReplyDraftContext";
import { useToast } from "@/src/context/ToastContext";
import { deleteAllSavedData } from "@/src/lib/delete-data";
import { haptic } from "@/src/lib/haptics";
import { colors, fonts, textScaleCap, textStyles } from "@/src/theme";

export default function PrivacyScreen() {
  const router = useRouter();
  const toast = useToast();
  const draft = useReplyDraft();
  const side = useSidePadding();

  const [historyOpen, setHistoryOpen] = useState(false);

  // ---- Sending to Anthropic ----
  // On is an explicit yes and is recorded before it counts. Off takes effect
  // on this phone at once.
  const consent = useAiConsent();
  const [savingConsent, setSavingConsent] = useState(false);
  const changeConsent = async (next: boolean) => {
    if (savingConsent) return;
    setSavingConsent(true);
    const outcome = await answerAiConsent(next);
    setSavingConsent(false);
    if (outcome === "failed") toast.error(`${AI_CONSENT.saveFailedTitle}. ${AI_CONSENT.saveFailedBody}`);
  };
  const [deletingHistory, setDeletingHistory] = useState(false);

  const [allOpen, setAllOpen] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [deletingAll, setDeletingAll] = useState(false);
  const [allError, setAllError] = useState<string | null>(null);

  const deleteHistory = async () => {
    if (deletingHistory) return;
    setDeletingHistory(true);
    try {
      await deleteAllGenerations();
      setHistoryOpen(false);
      haptic.success();
      toast.success("Your reply history is deleted.");
    } catch (err) {
      setHistoryOpen(false);
      toast.error(extractErrorMessage(err, "Could not delete your reply history."));
    } finally {
      setDeletingHistory(false);
    }
  };

  const typedDelete = confirmText.trim().toUpperCase() === "DELETE";
  const closeAll = () => {
    if (deletingAll) return;
    setAllOpen(false);
    setConfirmText("");
    setAllError(null);
  };

  const deleteAll = async () => {
    if (!typedDelete || deletingAll) return;
    setDeletingAll(true);
    setAllError(null);
    try {
      await deleteAllSavedData();
      draft.forgetPeople();
      draft.refresh();
      setAllOpen(false);
      setConfirmText("");
      haptic.success();
      toast.success("Your saved data is deleted.");
    } catch (err) {
      // Inside the sheet: a toast draws in the window under it, where the
      // sheet would hide it. DELETE stays typed, so trying again is one tap.
      setAllError(extractErrorMessage(err, "Could not delete everything."));
    } finally {
      setDeletingAll(false);
    }
  };

  const blocks = RETENTION_BLOCKS;

  return (
    <Screen scroll={false} padding="none" contentStyle={styles.screen} testID="privacy-page">
      <TitleBar title="What Lovli keeps" backTestID="privacy-back" />
      <ScrollView
        style={styles.flex}
        contentContainerStyle={[styles.body, { paddingHorizontal: side }]}
        showsVerticalScrollIndicator={false}
      >
        <Text maxFontSizeMultiplier={textScaleCap.heading} style={styles.headline} accessibilityRole="header">
          You decide what stays.
        </Text>
        <Text style={styles.intro}>{"Here's each kind of thing you share, and what happens to it."}</Text>

        <Card padded={false} style={styles.card} testID="retention-card">
          {blocks.map((block, i) => (
            <View key={block.title} style={[styles.block, i < blocks.length - 1 && styles.blockDivider]}>
              <Text style={styles.blockTitle}>{block.title}</Text>
              <Text style={styles.blockLine}>{block.line}</Text>
              {block.retention ? <Text style={styles.retention}>{block.retention}</Text> : null}
            </View>
          ))}
        </Card>
        <Text style={styles.footnote}>{RETENTION_FOOTNOTE}</Text>

        <View style={styles.section}>
          <SectionLabel>Your controls</SectionLabel>
          <GroupedList>
            <ListRow
              title={AI_CONSENT.rowTitle}
              subtitle={AI_CONSENT.rowLine}
              right={
                <Switch
                  value={canSendToModel(consent.value)}
                  onValueChange={changeConsent}
                  disabled={savingConsent}
                  accessibilityLabel={`${AI_CONSENT.rowTitle}. ${AI_CONSENT.rowLine}`}
                  testID="switch-ai-consent"
                />
              }
            />
            <ListRow
              title="Use People notes when writing replies"
              right={
                <Switch
                  value={draft.notesPrefs.use_notes}
                  onValueChange={(next) => draft.updateNotesPrefs({ use_notes: next })}
                  accessibilityLabel="Use People notes when writing replies"
                  testID="switch-use-notes"
                />
              }
            />
            <ListRow
              title="Let chats suggest new notes"
              subtitle="You approve each one before it's saved"
              right={
                <Switch
                  value={draft.notesPrefs.suggest_notes}
                  onValueChange={(next) => draft.updateNotesPrefs({ suggest_notes: next })}
                  accessibilityLabel="Let chats suggest new notes. You approve each one before it's saved"
                  testID="switch-suggest-notes"
                />
              }
            />
          </GroupedList>
        </View>

        <View style={styles.buttons}>
          <Button
            label="Delete reply history"
            iconLeft="trash"
            variant="secondary"
            size="medium"
            onPress={() => setHistoryOpen(true)}
            testID="delete-history-button"
          />
          <Button
            label="Delete all my data"
            iconLeft="trash"
            variant="destructive"
            size="medium"
            onPress={() => setAllOpen(true)}
            testID="delete-all-button"
          />
        </View>

        <View style={styles.section}>
          <GroupedList>
            <ListRow
              title="What Lovli has learned about how you write"
              onPress={() => router.push("/settings/learned")}
              testID="row-learned-style"
            />
          </GroupedList>
        </View>
      </ScrollView>

      <Dialog
        visible={historyOpen}
        title="Delete reply history?"
        body="This removes your saved chats, replies and results. Your people, their notes and what Lovli has learned about how you write all stay. This can't be undone."
        confirmLabel="Delete"
        destructive
        loading={deletingHistory}
        onConfirm={deleteHistory}
        onCancel={() => !deletingHistory && setHistoryOpen(false)}
        testID="delete-history-dialog"
      />

      <Sheet visible={allOpen} onClose={closeAll} title="Delete all your data?" testID="delete-all-sheet">
        <Text style={styles.sheetBody}>
          {"Every person, note, saved reply and Ask Lovli conversation is removed for good, along with what Lovli has learned about how you write. Your account stays. This can't be undone. Type DELETE to confirm."}
        </Text>
        <Input
          value={confirmText}
          onChangeText={setConfirmText}
          placeholder="DELETE"
          autoCapitalize="characters"
          autoCorrect={false}
          editable={!deletingAll}
          accessibilityLabel="Type DELETE to confirm"
          containerStyle={styles.sheetInput}
          inputTestID="delete-all-input"
        />
        {allError ? (
          <View style={styles.sheetError} accessibilityRole="alert" accessibilityLiveRegion="polite">
            <Icon name="alert-triangle" size={15} color={colors.negative} />
            <Text style={styles.sheetErrorText} testID="delete-all-error">
              {allError}
            </Text>
          </View>
        ) : null}
        <Button
          label="Delete everything"
          variant="destructiveFilled"
          onPress={deleteAll}
          disabled={!typedDelete}
          loading={deletingAll}
          style={styles.sheetButton}
          testID="delete-all-confirm"
        />
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: { gap: 0, maxWidth: undefined },
  flex: { flex: 1, width: "100%", maxWidth: 480, alignSelf: "center" },
  body: { paddingTop: 4, paddingBottom: 32 },
  headline: { ...textStyles.displayXs, color: colors.text },
  intro: { ...textStyles.bodySmall, color: colors.textSecondary, marginTop: 8 },
  card: { marginTop: 16, paddingVertical: 2, paddingHorizontal: 16 },
  block: { paddingVertical: 14 },
  blockDivider: { borderBottomWidth: 1, borderBottomColor: colors.border },
  blockTitle: { fontFamily: fonts.semibold, fontSize: 15.5, lineHeight: 21, color: colors.text },
  blockLine: { fontFamily: fonts.regular, fontSize: 13.5, lineHeight: 19.5, color: colors.textSecondary, marginTop: 2 },
  retention: { fontFamily: fonts.bold, fontSize: 13, lineHeight: 18, color: colors.positive, marginTop: 6 },
  footnote: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 19, color: colors.textSecondary, marginTop: 10 },
  section: { marginTop: 20 },
  buttons: { marginTop: 20, gap: 10 },
  sheetBody: { fontFamily: fonts.regular, fontSize: 14.5, lineHeight: 21.75, color: colors.textSecondary },
  sheetInput: { marginTop: 16 },
  sheetError: { flexDirection: "row", alignItems: "flex-start", gap: 6, marginTop: 10 },
  sheetErrorText: { flex: 1, fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18, color: colors.negative },
  sheetButton: { marginTop: 16 },
});
