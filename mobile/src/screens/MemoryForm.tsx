// Add a person, and Edit person (spec 5.8). One form for both routes:
// `memory/add` and `memory/edit/[id]`.
//
// Five fields: the name, where things are (four chips, tap again to clear),
// how they met, the birthday as a day and a month, and notes.
//
// Editing sends only what changed (the rule is `personPatch`). A card from
// an older build carries eight fields this form has no place for: likes,
// dislikes, communication style, inside jokes, important dates, best
// approach, boundaries and goal. They open gathered into Notes, one labelled
// line each, so they can be read and changed. Saving writes Notes and empties
// those fields. Leaving without saving changes nothing.
// Saved facts and deleting the person live on the profile now.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Keyboard, ScrollView, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MemoryCard, createMemoryCard, listMemoryCards, patchMemoryCard } from "@/src/api/endpoints";
import { extractErrorMessage } from "@/src/api/client";
import { Button } from "@/src/components/Button";
import { Chip } from "@/src/components/Chip";
import { Input } from "@/src/components/Input";
import { LoadingDots } from "@/src/components/LoadingDots";
import { Screen, useSidePadding } from "@/src/components/Screen";
import { TitleBar } from "@/src/components/TitleBar";
import { useReplyDraft } from "@/src/context/ReplyDraftContext";
import { useToast } from "@/src/context/ToastContext";
import { useKeyboardVisible } from "@/src/hooks/useKeyboardVisible";
import { track } from "@/src/lib/analytics";
import { resyncNotificationsFromStorage } from "@/src/utils/notifications";
import {
  EMPTY_PERSON_FORM,
  PersonFormValues,
  formFromCard,
  newPersonBody,
  parseBirthday,
  personFormProblem,
  personPatch,
  stageChoices,
  withBirthday,
} from "@/src/utils/people-logic";
import { colors, fonts, textStyles } from "@/src/theme";

const BIRTHDAY_UNCLEAR = "Use a day and a month, like 9 August.";
const NOTES_MAX = 2000;

type Props = {
  mode: "create" | "edit";
  id?: string;
};

export const MemoryForm: React.FC<Props> = ({ mode, id }) => {
  const router = useRouter();
  const toast = useToast();
  const side = useSidePadding();
  const insets = useSafeAreaInsets();
  const keyboardVisible = useKeyboardVisible();
  const draft = useReplyDraft();
  const editing = mode === "edit";

  const [original, setOriginal] = useState<MemoryCard | null>(null);
  const [values, setValues] = useState<PersonFormValues>(EMPTY_PERSON_FORM);
  const [loading, setLoading] = useState(editing);
  const [saving, setSaving] = useState(false);
  // "Save" waits for a name. A birthday that cannot be read is pointed out
  // once "Save" was tried, and the message goes as soon as it is fixed.
  const [tried, setTried] = useState(false);

  // The reply draft already holds the people. Start from its copy, and only
  // ask the server when it has none (the screen was opened by a link).
  const known = useRef(draft.people);
  useEffect(() => {
    if (!editing || !id) return;
    let live = true;
    const use = (card: MemoryCard) => {
      setOriginal(card);
      setValues(formFromCard(card));
      setLoading(false);
    };
    const local = known.current.find((c) => c.id === id);
    if (local) {
      use(local);
      return;
    }
    listMemoryCards()
      .then((cards) => {
        if (!live) return;
        const found = cards.find((c) => c.id === id);
        if (found) use(found);
        else router.back();
      })
      .catch(() => {
        if (live) router.back();
      });
    return () => {
      live = false;
    };
    // Load once per person: the router's identity changes while navigating.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing, id]);

  const set = <K extends keyof PersonFormValues>(key: K, value: PersonFormValues[K]) =>
    setValues((current) => ({ ...current, [key]: value }));

  const problem = personFormProblem(values);
  // Notes gathered from an older card may already be longer than the usual
  // limit. Nothing of them is ever cut.
  const notesMax = Math.max(NOTES_MAX, original ? formFromCard(original).notes.length : 0);
  const stages = useMemo(() => stageChoices(original ? formFromCard(original).stage : ""), [original]);

  const save = async () => {
    if (saving) return;
    setTried(true);
    if (problem) return;
    Keyboard.dismiss();
    setSaving(true);
    try {
      if (editing && original) {
        let patch = personPatch(original, values);
        if (patch.timeline) {
          // The timeline is sent whole. Start from the newest copy of it, so a
          // moment added a second ago on the profile is never dropped.
          const fresh = (await listMemoryCards()).find((c) => c.id === original.id);
          if (fresh) patch = { ...patch, timeline: withBirthday(fresh.timeline, parseBirthday(values.birthday)) };
        }
        if (Object.keys(patch).length > 0) {
          await patchMemoryCard(original.id, patch);
          if (patch.timeline) resyncNotificationsFromStorage(); // the birthday reminder
          await draft.refresh();
          toast.success(`Saved to ${values.name.trim()}'s notes`);
        }
        router.back();
      } else {
        const created = await createMemoryCard(newPersonBody(values));
        track("memory_card_created");
        if (created.timeline?.length) resyncNotificationsFromStorage();
        await draft.refresh();
        // The new person's profile takes this screen's place, so "back" from
        // it returns to wherever "Add person" was tapped.
        router.replace(`/memory/${created.id}`);
      }
    } catch (err) {
      toast.error(extractErrorMessage(err, "Could not save right now."));
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <Screen scroll={false} padding="none" testID="memory-form-loading">
        <TitleBar title="Edit person" backTestID="memory-form-back" />
        <View style={styles.loading}>
          <LoadingDots />
        </View>
      </Screen>
    );
  }

  return (
    <Screen
      scroll={false}
      padding="none"
      // The title bar stays put and the fields scroll under it. With the
      // keyboard up, the fields run right down to it.
      contentStyle={{ gap: 0, paddingBottom: keyboardVisible ? 0 : Math.max(insets.bottom, 16) }}
      testID={editing ? "memory-edit-page" : "memory-add-page"}
    >
      <TitleBar title={editing ? "Edit person" : "Add a person"} backTestID="memory-form-back" />
      <ScrollView
        style={styles.flex}
        contentContainerStyle={[styles.body, { paddingHorizontal: side }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Input
          label="Name"
          value={values.name}
          onChangeText={(v) => set("name", v)}
          placeholder="Their first name"
          autoCapitalize="words"
          autoCorrect={false}
          autoFocus={!editing}
          maxLength={80}
          returnKeyType="next"
          inputTestID="person-name-input"
        />

        <View style={styles.field}>
          <Text style={styles.label}>
            {"Where are things? "}
            <Text style={styles.optional}>Optional</Text>
          </Text>
          <View style={styles.chips}>
            {stages.map((stage) => (
              <Chip
                key={stage}
                label={stage}
                selected={values.stage.toLowerCase() === stage.toLowerCase()}
                onPress={() => set("stage", values.stage.toLowerCase() === stage.toLowerCase() ? "" : stage)}
                testID={`person-stage-${stage}`}
              />
            ))}
          </View>
        </View>

        <Input
          label="How did you meet?"
          optional
          value={values.whereMet}
          onChangeText={(v) => set("whereMet", v)}
          placeholder="Hinge, college, a friend..."
          maxLength={80}
          containerStyle={styles.field}
          inputTestID="person-met-input"
        />

        <Input
          label="Birthday"
          optional
          value={values.birthday}
          onChangeText={(v) => set("birthday", v)}
          placeholder="Day and month"
          autoCorrect={false}
          maxLength={30}
          error={tried && problem === "birthday" ? BIRTHDAY_UNCLEAR : null}
          containerStyle={styles.field}
          inputTestID="person-birthday-input"
        />

        <Input
          label="Notes"
          optional
          multiline
          value={values.notes}
          onChangeText={(v) => set("notes", v)}
          placeholder="Anything worth remembering"
          maxLength={notesMax}
          containerStyle={styles.field}
          inputTestID="person-notes-input"
        />

        <Text style={styles.footnote}>Only what you type here is saved.</Text>

        {/* A flexible gap pins the button low on a tall screen. */}
        <View style={styles.gap} />
        <Button
          label={editing ? "Save changes" : "Save person"}
          onPress={save}
          disabled={!values.name.trim()}
          loading={saving}
          testID="memory-save-button"
        />
      </ScrollView>
    </Screen>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  body: { flexGrow: 1, paddingTop: 8, paddingBottom: 8 },
  loading: { flex: 1, alignItems: "center", justifyContent: "center" },
  field: { marginTop: 20 },
  label: { ...textStyles.fieldLabel, color: colors.text, marginBottom: 8 },
  optional: { fontFamily: fonts.medium, color: colors.textSecondary },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  footnote: { ...textStyles.secondarySmall, color: colors.textSecondary, marginTop: 10 },
  gap: { flexGrow: 1, minHeight: 20 },
});
