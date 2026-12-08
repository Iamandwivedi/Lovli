// "Your style": what Lovli has learned about how the user writes. Reached
// from What Lovli keeps ("What Lovli has learned about how you write").
//
// It is the user's own writing profile, not anything about a person they are
// texting. The controls: remove one thing Lovli learned, pause learning, and
// reset everything with a typed RESET.
//
// The logic is unchanged. The copy says "copy and edit" (9.1): skipping a
// reply teaches Lovli nothing.
import React, { useCallback, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useFocusEffect } from "expo-router";
import {
  LearnedItem,
  MemorySummary,
  deleteLearnedMemory,
  getMemorySummary,
  pauseLearnedMemory,
  removeLearnedPreference,
} from "@/src/api/endpoints";
import { extractErrorMessage } from "@/src/api/client";
import { Button } from "@/src/components/Button";
import { Card } from "@/src/components/Card";
import { GroupedList, ListRow } from "@/src/components/GroupedList";
import { Icon } from "@/src/components/Icon";
import { Input } from "@/src/components/Input";
import { LinkButton } from "@/src/components/LinkButton";
import { LoadingDots } from "@/src/components/LoadingDots";
import { Screen, useSidePadding } from "@/src/components/Screen";
import { SectionLabel } from "@/src/components/SectionLabel";
import { Sheet } from "@/src/components/Sheet";
import { Switch } from "@/src/components/Switch";
import { TitleBar } from "@/src/components/TitleBar";
import { useToast } from "@/src/context/ToastContext";
import { colors, fonts, textStyles } from "@/src/theme";

export default function LearnedScreen() {
  const toast = useToast();
  const side = useSidePadding();
  const [summary, setSummary] = useState<MemorySummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [resetting, setResetting] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);

  const load = useCallback(() => {
    getMemorySummary()
      .then(setSummary)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const togglePause = async (next: boolean) => {
    if (!summary) return;
    setSummary({ ...summary, paused: next });
    try {
      await pauseLearnedMemory(next);
      toast.success(next ? "Paused. Lovli stops learning for now." : "Learning again.");
    } catch (err) {
      setSummary({ ...summary, paused: !next });
      toast.error(extractErrorMessage(err, "Could not save."));
    }
  };

  const removeItem = async (item: LearnedItem) => {
    if (!summary) return;
    setSummary({ ...summary, learned: summary.learned.filter((l) => l.id !== item.id) });
    try {
      await removeLearnedPreference(item.id);
      toast.success("Forgotten.");
    } catch (err) {
      load();
      toast.error(extractErrorMessage(err, "Could not remove that."));
    }
  };

  const typedReset = confirmText.trim().toUpperCase() === "RESET";
  const closeConfirm = () => {
    if (resetting) return;
    setConfirmOpen(false);
    setConfirmText("");
    setResetError(null);
  };
  const resetAll = async () => {
    if (!typedReset || resetting) return;
    setResetting(true);
    setResetError(null);
    try {
      await deleteLearnedMemory();
      setConfirmOpen(false);
      setConfirmText("");
      toast.success("Clean slate. Lovli starts learning you fresh.");
      load();
    } catch (err) {
      // Inside the sheet: a toast draws in the window under it, where the
      // sheet would hide it.
      setResetError(extractErrorMessage(err, "Could not reset."));
    } finally {
      setResetting(false);
    }
  };

  const coldStart = !summary || summary.is_cold_start || summary.learned.length === 0;

  return (
    <Screen scroll={false} padding="none" contentStyle={styles.screen} testID="learned-page">
      <TitleBar title="Your style" backTestID="learned-back" />
      <ScrollView
        style={styles.flex}
        contentContainerStyle={[styles.body, { paddingHorizontal: side }]}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.intro}>
          Lovli quietly learns how you text from what you copy and edit, so replies sound like you, not a bot.
        </Text>

        {loading ? (
          <View style={styles.loading} accessibilityLabel="Loading">
            <LoadingDots />
          </View>
        ) : coldStart ? (
          <Card style={styles.section} testID="learned-empty">
            <Text style={styles.emptyTitle}>Nothing learned yet</Text>
            <Text style={styles.emptyBody}>
              {"Generate a few replies, copy the ones you like, edit the ones you don't. I pick up your style as you go."}
            </Text>
          </Card>
        ) : (
          <View style={styles.section}>
            <SectionLabel>Lovli has learned</SectionLabel>
            <GroupedList testID="learned-list">
              {summary!.learned.map((item) => (
                <ListRow
                  key={item.id}
                  title={item.label}
                  right={
                    <LinkButton
                      label="Remove"
                      accessibilityLabel={`Remove: ${item.label}`}
                      onPress={() => removeItem(item)}
                      testID={`learned-remove-${item.key}`}
                    />
                  }
                />
              ))}
            </GroupedList>
          </View>
        )}

        <View style={styles.section}>
          <SectionLabel>Controls</SectionLabel>
          <GroupedList>
            <ListRow
              title="Pause learning"
              right={
                <Switch
                  value={!!summary?.paused}
                  onValueChange={togglePause}
                  disabled={!summary}
                  accessibilityLabel="Pause learning"
                  testID="learned-pause-toggle"
                />
              }
            />
            <ListRow
              title="Reset what Lovli learned"
              destructive
              onPress={() => setConfirmOpen(true)}
              testID="learned-reset-row"
            />
          </GroupedList>
          <Text style={styles.hint}>
            Resetting only clears your learned texting style. Your people and their notes stay untouched.
          </Text>
        </View>
      </ScrollView>

      <Sheet visible={confirmOpen} onClose={closeConfirm} title="Reset your style?" testID="reset-confirm-sheet">
        <Text style={styles.sheetBody}>
          Everything Lovli learned about how you text: gone. Type RESET to confirm.
        </Text>
        <Input
          value={confirmText}
          onChangeText={setConfirmText}
          placeholder="RESET"
          autoCapitalize="characters"
          autoCorrect={false}
          editable={!resetting}
          accessibilityLabel="Type RESET to confirm"
          containerStyle={styles.sheetInput}
          inputTestID="reset-confirm-input"
        />
        {resetError ? (
          <View style={styles.sheetError} accessibilityRole="alert" accessibilityLiveRegion="polite">
            <Icon name="alert-triangle" size={15} color={colors.negative} />
            <Text style={styles.sheetErrorText} testID="reset-confirm-error">
              {resetError}
            </Text>
          </View>
        ) : null}
        <Button
          label="Reset it all"
          variant="destructiveFilled"
          onPress={resetAll}
          disabled={!typedReset}
          loading={resetting}
          style={styles.sheetButton}
          testID="reset-confirm-button"
        />
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: { gap: 0, maxWidth: undefined },
  flex: { flex: 1, width: "100%", maxWidth: 480, alignSelf: "center" },
  body: { paddingTop: 4, paddingBottom: 32 },
  intro: { ...textStyles.bodySmall, color: colors.textSecondary },
  loading: { marginTop: 24, alignItems: "flex-start" },
  section: { marginTop: 20 },
  emptyTitle: { ...textStyles.cardTitle, color: colors.text },
  emptyBody: { ...textStyles.secondary, color: colors.textSecondary, marginTop: 4 },
  hint: { ...textStyles.secondarySmall, color: colors.textSecondary, marginTop: 8 },
  sheetBody: { fontFamily: fonts.regular, fontSize: 14.5, lineHeight: 21.75, color: colors.textSecondary },
  sheetInput: { marginTop: 16 },
  sheetError: { flexDirection: "row", alignItems: "flex-start", gap: 6, marginTop: 10 },
  sheetErrorText: { flex: 1, fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18, color: colors.negative },
  sheetButton: { marginTop: 16 },
});
