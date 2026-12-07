// Quick setup: one optional screen between sign in and Reply home.
// A name, the reply language, and what the user wants help with. Everything
// is optional and can be changed later in Settings.
//
// Continue saves the name with patchSettings, the language with
// patchOnboarding, and the chosen help topics as the goal with saveGoal.
// Skip calls patchOnboarding with only the timezone. Either way the account
// is marked as set up, so this screen is not shown again.
import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { Chip } from "@/src/components/Chip";
import { Input } from "@/src/components/Input";
import { PrimaryButton } from "@/src/components/PrimaryButton";
import { Screen, useSidePadding } from "@/src/components/Screen";
import { SegmentedControl } from "@/src/components/SegmentedControl";
import { TitleBar } from "@/src/components/TitleBar";
import { useAuth } from "@/src/context/AuthContext";
import { useToast } from "@/src/context/ToastContext";
import { extractErrorMessage } from "@/src/api/client";
import { Language, getTimezone, patchOnboarding, patchSettings } from "@/src/api/endpoints";
import { DEFAULT_LANGUAGE, LANGUAGE_OPTIONS } from "@/src/constants/languages";
import { track } from "@/src/lib/analytics";
import { saveGoal } from "@/src/lib/user-prefs";
import { colors, textScaleCap, textStyles } from "@/src/theme";

const HELP_TOPICS = [
  "Replying to texts",
  "Starting a chat",
  "Reading the signals",
  "Planning a date",
] as const;

export default function OnboardingScreen() {
  const router = useRouter();
  const { user, isAuthed, updateUser } = useAuth();
  const toast = useToast();
  const side = useSidePadding("brand");

  const [name, setName] = useState(user?.name || "");
  const [language, setLanguage] = useState<Language>(
    (user?.language_preference as Language) || DEFAULT_LANGUAGE,
  );
  const [topics, setTopics] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const toggleTopic = (topic: string) =>
    setTopics((current) =>
      current.includes(topic) ? current.filter((t) => t !== topic) : [...current, topic],
    );

  const finish = async (skip: boolean) => {
    if (saving) return;
    try {
      setSaving(true);
      if (skip) {
        updateUser(await patchOnboarding({ timezone: getTimezone() }));
      } else {
        const cleanName = name.trim();
        if (cleanName && cleanName !== user?.name) {
          await patchSettings({ name: cleanName });
        }
        // Last, so the user it returns already carries the new name.
        updateUser(
          await patchOnboarding({ language_preference: language, timezone: getTimezone() }),
        );
        // In the order the chips are shown, not the order they were tapped.
        const chosen = HELP_TOPICS.filter((t) => topics.includes(t));
        if (chosen.length > 0) await saveGoal(chosen.join(", "));
      }
      track("onboarding_completed");
      router.replace("/(tabs)/reply");
    } catch (err) {
      toast.error(extractErrorMessage(err, "Could not save preferences."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen padding="none" contentStyle={styles.content} testID="onboarding-page">
      <TitleBar
        // Already signed in here, so there is nothing to go back to.
        showBack={!isAuthed && router.canGoBack()}
        rightLink={{ label: "Skip", onPress: () => finish(true), testID: "onboarding-skip-button" }}
      />
      <View style={[styles.body, { paddingHorizontal: side }]}>
        <Text maxFontSizeMultiplier={textScaleCap.heading} style={styles.headline} accessibilityRole="header">
          Make it yours.
        </Text>
        <Text style={styles.sub}>
          Three quick things. All optional, and you can change them later.
        </Text>

        <Input
          label="What should I call you?"
          value={name}
          onChangeText={setName}
          autoCapitalize="words"
          autoComplete="name"
          textContentType="givenName"
          returnKeyType="done"
          maxLength={60}
          containerStyle={styles.nameField}
          inputTestID="onboarding-name-input"
        />

        <Text style={styles.label}>Which language do you text in?</Text>
        <SegmentedControl
          options={LANGUAGE_OPTIONS}
          value={language}
          onChange={setLanguage}
          accessibilityLabel="Language"
          testID="onboarding-option"
        />

        <Text style={[styles.label, styles.topicsLabel]}>What do you want help with?</Text>
        <View style={styles.chips}>
          {HELP_TOPICS.map((topic) => (
            <Chip
              key={topic}
              label={topic}
              selected={topics.includes(topic)}
              onPress={() => toggleTopic(topic)}
              testID={`onboarding-topic-${topic}`}
            />
          ))}
        </View>

        <View style={styles.spacer} />

        <PrimaryButton
          label="Continue"
          onPress={() => finish(false)}
          loading={saving}
          testID="onboarding-continue-button"
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, gap: 0 },
  body: { flexGrow: 1, paddingBottom: 8 },
  headline: { ...textStyles.displaySmall, color: colors.text, marginTop: 8 },
  sub: { ...textStyles.bodySmall, color: colors.textSecondary, marginTop: 8 },
  nameField: { marginTop: 28 },
  label: { ...textStyles.fieldLabel, color: colors.text, marginTop: 24, marginBottom: 6 },
  topicsLabel: { marginBottom: 8 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  spacer: { flexGrow: 1, minHeight: 24 },
});
