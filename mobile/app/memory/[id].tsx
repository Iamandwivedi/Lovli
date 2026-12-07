// Person profile (spec 5.8). Title bar with "Edit", the header, "Get a reply"
// and "Ask Lovli", then: About, The little things, Lovli noticed, Your story
// so far, the notes switch for this person, and the delete row.
//
// What comes from where (decisions 6, 7 and 21):
//   the card itself        the server, through the list the reply draft holds
//   "Lovli noticed"        guesses waiting on this phone. Nothing is a fact
//                          until "Keep" writes it to the card.
//   "Added by you"         a note on this phone of which facts the user typed
//   the notes switch       this phone
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import {
  MemoryCard,
  MemoryCardInput,
  MemoryFact,
  TimelineEntry,
  patchMemoryCard,
} from "@/src/api/endpoints";
import { extractErrorMessage } from "@/src/api/client";
import { Avatar } from "@/src/components/Avatar";
import { Button } from "@/src/components/Button";
import { Card } from "@/src/components/Card";
import { Dialog } from "@/src/components/Dialog";
import { GroupedList, ListRow } from "@/src/components/GroupedList";
import { Icon } from "@/src/components/Icon";
import { LinkButton } from "@/src/components/LinkButton";
import { Screen, useSidePadding } from "@/src/components/Screen";
import { SectionLabel } from "@/src/components/SectionLabel";
import { Switch } from "@/src/components/Switch";
import { TitleBar } from "@/src/components/TitleBar";
import { useFocusRing } from "@/src/components/focus";
import { FactSheet } from "@/src/components/people/FactSheet";
import { MomentSheet } from "@/src/components/people/MomentSheet";
import { useAsk } from "@/src/context/AskContext";
import { useReplyDraft } from "@/src/context/ReplyDraftContext";
import { useToast } from "@/src/context/ToastContext";
import { deletePerson } from "@/src/lib/delete-person";
import { forgetFact, isOwnFact, markOwnFact, readOwnFacts } from "@/src/lib/fact-sources";
import { chatNotesDefault } from "@/src/lib/notes-prefs";
import { dropPendingGuess, readPendingGuesses } from "@/src/lib/pending-guesses";
import { resyncNotificationsFromStorage } from "@/src/utils/notifications";
import {
  aboutHeading,
  aboutRows,
  deletePersonBody,
  momentTitle,
  factRowText,
  orderedTimeline,
  sameFact,
  timelineLine,
} from "@/src/utils/people-logic";
import { PendingGuess, stageLine } from "@/src/utils/reply-logic";
import { colors, fontFor, fonts, textScaleCap, textStyles } from "@/src/theme";

const GUESS_NOTE = "A guess from your chats, not a fact. It's only saved if you keep it.";
const NOTES_OFF = "Off: nothing new is saved from replies";
const NOTES_ON = "On: I'll suggest notes from new chats, and you approve each one";

export default function PersonProfile() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const side = useSidePadding();
  const toast = useToast();
  const draft = useReplyDraft();
  const ask = useAsk();
  const deleteFocus = useFocusRing();

  // The card as last saved here, until the shared list catches up.
  const [saved, setSaved] = useState<MemoryCard | null>(null);
  const [guesses, setGuesses] = useState<PendingGuess[]>([]);
  const [ownFacts, setOwnFacts] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  // Null: closed. "new": adding. A number: editing the fact at that index.
  const [factTarget, setFactTarget] = useState<number | "new" | null>(null);
  const [momentOpen, setMomentOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const leaving = useRef(false);

  const fromList = useMemo(() => draft.people.find((p) => p.id === id) || null, [draft.people, id]);
  useEffect(() => {
    setSaved(null); // the list is newer than anything kept here
  }, [fromList]);
  const card = saved ?? fromList;

  const { refresh } = draft;
  useFocusEffect(
    useCallback(() => {
      refresh();
      if (!id) return;
      let live = true;
      readPendingGuesses(id).then((list) => live && setGuesses(list));
      readOwnFacts(id).then((own) => live && setOwnFacts(own));
      return () => {
        live = false;
      };
    }, [id, refresh]),
  );

  // Opened for someone who is gone (deleted on another phone, or a stale link).
  const missing = draft.peopleReady && !card;
  useEffect(() => {
    if (missing && !leaving.current) router.back();
  }, [missing, router]);

  if (!card) {
    return (
      <Screen scroll={false} padding="none" testID="person-detail-page">
        <TitleBar backTestID="person-back-button" />
      </Screen>
    );
  }

  const name = card.nickname;
  const stage = stageLine(card);
  const about = aboutRows(card);
  const facts = card.facts || [];
  const timeline = orderedTimeline(card.timeline);
  const suggest = chatNotesDefault(draft.notesPrefs, card.id);
  const savedToast = `Saved to ${name}'s notes`;

  /** Writes to the card. False when it failed, after saying so. */
  const patch = async (body: Partial<MemoryCardInput>): Promise<boolean> => {
    if (busy) return false;
    setBusy(true);
    try {
      setSaved(await patchMemoryCard(card.id, body));
      refresh();
      return true;
    } catch (err) {
      toast.error(extractErrorMessage(err, "Could not save that."));
      return false;
    } finally {
      setBusy(false);
    }
  };

  // ---- The little things ----
  const saveFact = async (fact: MemoryFact) => {
    const editing = typeof factTarget === "number" ? facts[factTarget] : null;
    // The same thing twice helps nobody.
    const duplicate = facts.some((f, i) => i !== factTarget && sameFact(f.text, fact.text));
    if (duplicate) {
      setFactTarget(null);
      return;
    }
    const next = editing ? facts.map((f, i) => (i === factTarget ? fact : f)) : [...facts, fact];
    if (!(await patch({ facts: next }))) return;
    // Typed here, or reworded here: either way these are now the user's words.
    if (!editing || !sameFact(editing.text, fact.text)) {
      await markOwnFact(card.id, fact.text, editing?.text);
      setOwnFacts(await readOwnFacts(card.id));
    }
    setFactTarget(null);
    toast.success(savedToast);
  };

  const removeFact = async () => {
    if (typeof factTarget !== "number") return;
    const gone = facts[factTarget];
    if (!(await patch({ facts: facts.filter((_, i) => i !== factTarget) }))) return;
    await forgetFact(card.id, gone.text);
    setFactTarget(null);
  };

  // ---- Lovli noticed ----
  const settleGuess = async (guess: PendingGuess) => {
    await dropPendingGuess(card.id, guess.text);
    setGuesses((list) => list.filter((g) => !sameFact(g.text, guess.text)));
  };

  const keepGuess = async (guess: PendingGuess) => {
    const already = facts.some((f) => sameFact(f.text, guess.text));
    if (!already && !(await patch({ facts: [...facts, { text: guess.text, kind: guess.kind }] }))) return;
    await settleGuess(guess);
    toast.success(savedToast);
  };

  // ---- Your story so far ----
  const addMoment = async (entry: TimelineEntry) => {
    if (!(await patch({ timeline: [...(card.timeline || []), entry] }))) return;
    setMomentOpen(false);
    toast.success(savedToast);
    resyncNotificationsFromStorage(); // a new upcoming date needs its reminder
  };

  // ---- Delete ----
  const confirmDelete = async () => {
    if (deleting) return;
    setDeleting(true);
    leaving.current = true;
    try {
      await deletePerson(card.id);
      ask.forgetPerson(card.id);
      await refresh();
      setDeleteOpen(false);
      toast.success(`${name} is deleted.`);
      router.dismissTo("/(tabs)/memory");
    } catch (err) {
      leaving.current = false;
      setDeleteOpen(false);
      toast.error(extractErrorMessage(err, "Could not delete right now."));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Screen scroll={false} padding="none" contentStyle={styles.screen} testID="person-detail-page">
      <TitleBar
        backTestID="person-back-button"
        rightLink={{
          label: "Edit",
          onPress: () => router.push(`/memory/edit/${card.id}`),
          testID: "person-edit-button",
        }}
      />
      <ScrollView
        style={styles.flex}
        contentContainerStyle={[styles.body, { paddingHorizontal: side }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <Avatar name={name} id={card.id} size={64} />
          <View style={styles.headerTexts}>
            <Text maxFontSizeMultiplier={textScaleCap.heading} style={[styles.name, { fontFamily: fontFor(name, "bold") }]} accessibilityRole="header">
              {name}
            </Text>
            {stage ? <Text style={[styles.stage, { fontFamily: fontFor(stage) }]}>{stage}</Text> : null}
          </View>
        </View>

        <View style={styles.actions}>
          <Button
            label="Get a reply"
            size="small"
            onPress={() => {
              leaving.current = true;
              draft.seedDraft({ personId: card.id });
              router.dismissTo("/(tabs)/reply");
            }}
            style={styles.action}
            testID="person-get-reply"
          />
          <Button
            label="Ask Lovli"
            variant="secondary"
            size="small"
            onPress={() => {
              leaving.current = true;
              ask.setHomePerson(card.id);
              router.dismissTo("/(tabs)/ask-lovli");
            }}
            style={styles.action}
            testID="person-ask-lovli"
          />
        </View>

        {about.length > 0 ? (
          <View style={styles.firstSection} testID="person-about">
            <SectionLabel>{aboutHeading(name)}</SectionLabel>
            <GroupedList>
              {about.map((row) => (
                <ListRow key={row.title} title={row.title} value={row.value} valueNumberOfLines={4} />
              ))}
            </GroupedList>
          </View>
        ) : null}

        <View style={about.length > 0 ? styles.section : styles.firstSection} testID="person-facts">
          <SectionLabel>The little things</SectionLabel>
          {facts.length > 0 ? (
            <GroupedList>
              {facts.map((fact, i) => (
                <ListRow
                  key={`${fact.text}-${i}`}
                  title={factRowText(fact)}
                  subtitle={isOwnFact(ownFacts, fact.text) ? "Added by you" : undefined}
                  chevron={false}
                  onPress={() => setFactTarget(i)}
                  accessibilityLabel={`${factRowText(fact)}. Edit`}
                  testID={`person-fact-${i}`}
                />
              ))}
            </GroupedList>
          ) : null}
          <LinkButton
            label="Add a little thing"
            onPress={() => setFactTarget("new")}
            style={styles.textAction}
            testID="person-add-fact"
          />
        </View>

        {guesses.length > 0 ? (
          <View style={styles.sectionAfterLink} testID="person-guesses">
            <SectionLabel>Lovli noticed</SectionLabel>
            <View style={styles.guesses}>
              {guesses.map((guess) => (
                <Card key={guess.text} tinted testID="person-guess">
                  <Text style={[styles.guessText, { fontFamily: fontFor(guess.text, "medium") }]}>{guess.text}</Text>
                  <Text style={styles.guessNote}>{GUESS_NOTE}</Text>
                  <View style={styles.guessButtons}>
                    <Button
                      label="Keep"
                      variant="secondary"
                      size="compact"
                      iconLeft="check"
                      onPress={() => keepGuess(guess)}
                      disabled={busy}
                      testID="guess-keep"
                    />
                    <Button
                      label="Not true"
                      variant="secondary"
                      size="compact"
                      iconLeft="x"
                      onPress={() => settleGuess(guess)}
                      disabled={busy}
                      testID="guess-not-true"
                    />
                  </View>
                </Card>
              ))}
            </View>
          </View>
        ) : null}

        <View style={styles.sectionAfterLink} testID="person-story">
          <SectionLabel>Your story so far</SectionLabel>
          {timeline.length > 0 ? (
            <Card>
              {timeline.map((entry, i) => {
                const line = timelineLine(entry);
                const title = momentTitle(entry, name);
                return (
                  <View key={`${entry.title}-${i}`} style={styles.moment}>
                    <View style={[styles.dot, entry.upcoming ? styles.dotUpcoming : styles.dotPast]} />
                    <View style={[styles.momentTexts, i < timeline.length - 1 && styles.momentGap]}>
                      <Text style={[styles.momentTitle, { fontFamily: fontFor(title, "semibold") }]}>
                        {title}
                      </Text>
                      {line ? <Text style={[styles.momentLine, { fontFamily: fontFor(line) }]}>{line}</Text> : null}
                    </View>
                  </View>
                );
              })}
            </Card>
          ) : null}
          <LinkButton
            label="Add a moment"
            onPress={() => setMomentOpen(true)}
            style={styles.textAction}
            testID="add-moment-button"
          />
        </View>

        <GroupedList style={styles.sectionAfterLink}>
          <ListRow
            title="Let new chats suggest notes"
            subtitle={suggest ? NOTES_ON : NOTES_OFF}
            right={
              <Switch
                value={suggest}
                onValueChange={(next) =>
                  draft.updateNotesPrefs({ per_person: { ...draft.notesPrefs.per_person, [card.id]: next } })
                }
                accessibilityLabel="Let new chats suggest notes"
                testID="person-suggest-notes"
              />
            }
          />
        </GroupedList>

        <Pressable
          onPress={() => setDeleteOpen(true)}
          accessibilityRole="button"
          accessibilityLabel={`Delete ${name} and everything saved`}
          testID="memory-delete-person"
          {...deleteFocus.focusProps}
          style={({ pressed }) => [styles.deleteRow, pressed && styles.pressed, deleteFocus.ringStyle]}
        >
          <Icon name="trash" size={18} color={colors.negative} />
          <Text style={[styles.deleteText, { fontFamily: fontFor(name, "semibold") }]}>
            {`Delete ${name} and everything saved`}
          </Text>
        </Pressable>
      </ScrollView>

      <FactSheet
        visible={factTarget !== null}
        onClose={() => setFactTarget(null)}
        fact={typeof factTarget === "number" ? facts[factTarget] ?? null : null}
        busy={busy}
        onSave={saveFact}
        onRemove={removeFact}
      />
      <MomentSheet visible={momentOpen} onClose={() => setMomentOpen(false)} busy={busy} onSave={addMoment} />
      <Dialog
        visible={deleteOpen}
        title={`Delete ${name}?`}
        body={deletePersonBody(name)}
        confirmLabel="Delete"
        cancelLabel="Cancel"
        destructive
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteOpen(false)}
        testID="delete-person-dialog"
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: { gap: 0 },
  flex: { flex: 1 },
  body: { paddingBottom: 24 },
  header: { flexDirection: "row", alignItems: "center", gap: 14 },
  headerTexts: { flex: 1, minWidth: 0 },
  name: { ...textStyles.h2Name, color: colors.text },
  stage: { ...textStyles.bodySmall, color: colors.textSecondary },
  actions: { flexDirection: "row", gap: 8, marginTop: 16 },
  action: { flex: 1 },
  firstSection: { marginTop: 24 },
  section: { marginTop: 20 },
  // A section that follows a 44 tall text link: the link's own space counts.
  sectionAfterLink: { marginTop: 12 },
  textAction: { alignSelf: "flex-start", marginLeft: -6, marginTop: 2 },
  guesses: { gap: 10 },
  guessText: { fontFamily: fonts.medium, fontSize: 15.5, lineHeight: 21.7, color: colors.text },
  guessNote: { ...textStyles.secondarySmall, color: colors.textSecondary, marginTop: 4 },
  guessButtons: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 },
  moment: { flexDirection: "row", gap: 12 },
  dot: { width: 10, height: 10, borderRadius: 5, marginTop: 6 },
  dotPast: { backgroundColor: colors.brand },
  dotUpcoming: { borderWidth: 2, borderColor: colors.brand },
  momentTexts: { flex: 1 },
  momentGap: { paddingBottom: 14 },
  momentTitle: { fontFamily: fonts.semibold, fontSize: 15, lineHeight: 21, color: colors.text },
  momentLine: { ...textStyles.secondarySmall, color: colors.textSecondary },
  deleteRow: { minHeight: 48, marginTop: 12, flexDirection: "row", alignItems: "center", gap: 10, alignSelf: "flex-start" },
  deleteText: { fontFamily: fonts.semibold, fontSize: 15, lineHeight: 21, color: colors.negative, flexShrink: 1 },
  pressed: { opacity: 0.6 },
});
