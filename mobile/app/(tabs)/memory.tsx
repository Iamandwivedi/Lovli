// Your people (spec 5.8). The tab keeps its route name, `memory`.
//
// Heading with "Add person", then one card per person: avatar, name, the
// stage line, up to three small pills (the birthday, then saved likes and
// dates), and when the phone knows it, "Last chat with Lovli". With nobody
// saved, the empty state from 6.4.
//
// The list is the one the reply draft holds, so a person added or changed
// here is the same person Reply home and Ask Lovli see.
import React, { useCallback, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import type { MemoryCard } from "@/src/api/endpoints";
import { Avatar } from "@/src/components/Avatar";
import { Banner } from "@/src/components/Banner";
import { Button } from "@/src/components/Button";
import { EmptyState } from "@/src/components/EmptyState";
import { Icon } from "@/src/components/Icon";
import { Screen } from "@/src/components/Screen";
import { useFocusRing } from "@/src/components/focus";
import { useReplyDraft } from "@/src/context/ReplyDraftContext";
import { useOnline } from "@/src/hooks/useOnline";
import { lastChatLine, personPills } from "@/src/utils/people-logic";
import { sortByRecent, stageLine } from "@/src/utils/reply-logic";
import { colors, fontFor, fonts, layout, radius, textScaleCap, textStyles } from "@/src/theme";

const PersonCard: React.FC<{ card: MemoryCard; lastUsed?: string; onPress: () => void }> = ({
  card,
  lastUsed,
  onPress,
}) => {
  const { focusProps, ringStyle } = useFocusRing();
  const stage = stageLine(card);
  const pills = personPills(card);
  const lastChat = lastChatLine(lastUsed);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[card.nickname, stage, ...pills.map((p) => p.text), lastChat].filter(Boolean).join(". ")}
      testID={`memory-card-${card.id}`}
      {...focusProps}
      style={({ pressed }) => [styles.card, pressed && styles.cardPressed, ringStyle]}
    >
      <View style={styles.cardRow}>
        <Avatar name={card.nickname} id={card.id} size={48} />
        <View style={styles.cardTexts}>
          <Text style={[styles.name, { fontFamily: fontFor(card.nickname, "bold") }]} numberOfLines={1}>
            {card.nickname}
          </Text>
          {stage ? (
            <Text style={[styles.stage, { fontFamily: fontFor(stage) }]} numberOfLines={2}>
              {stage}
            </Text>
          ) : null}
        </View>
        <Icon name="chevron-right" size={18} color={colors.textSecondary} />
      </View>
      {pills.length > 0 ? (
        <View style={styles.pills}>
          {pills.map((pill, i) => (
            <View key={`${pill.text}-${i}`} style={styles.pill}>
              <Icon name={pill.icon} size={14} color={colors.textSecondary} />
              <Text style={[styles.pillText, { fontFamily: fontFor(pill.text, "medium") }]} numberOfLines={1}>
                {pill.text}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
      {lastChat ? <Text style={styles.lastChat}>{lastChat}</Text> : null}
    </Pressable>
  );
};

export default function PeopleScreen() {
  const router = useRouter();
  const draft = useReplyDraft();
  const { width } = useWindowDimensions();
  const online = useOnline();
  const [refreshing, setRefreshing] = useState(false);

  const { refresh } = draft;
  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh]),
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await refresh();
    setRefreshing(false);
  };

  const people = useMemo(() => sortByRecent(draft.people), [draft.people]);
  const add = () => router.push("/memory/add");
  // At 320 the heading and the button do not fit on one line.
  const narrow = width < layout.narrowWidth;

  const addButton = (
    <Button
      label="Add person"
      variant="secondary"
      size="compact"
      iconLeft="plus"
      onPress={add}
      style={narrow ? styles.addNarrow : undefined}
      testID="memory-add-button"
    />
  );

  return (
    <Screen
      testID="memory-page"
      bottomTabSpacing
      refreshing={refreshing}
      onRefresh={onRefresh}
      contentStyle={styles.content}
    >
      <View style={styles.header}>
        <View style={styles.headerTexts}>
          <Text maxFontSizeMultiplier={textScaleCap.heading} style={styles.h1} accessibilityRole="header">
            Your people
          </Text>
          <Text style={styles.subline}>The little things that matter.</Text>
        </View>
        {people.length > 0 && !narrow ? addButton : null}
      </View>
      {people.length > 0 && narrow ? addButton : null}

      {online ? null : (
        <Banner
          variant="caution"
          title="You're offline"
          body="I'll be ready when you're back."
          style={styles.list}
          testID="memory-offline-banner"
        />
      )}

      {!draft.peopleReady ? null : people.length === 0 ? (
        <EmptyState
          icon="users"
          title="No one here yet"
          body="Add someone you're talking to and I'll remember the little things."
          buttonLabel="Add person"
          buttonIcon="plus"
          onPress={add}
          style={styles.list}
          testID="memory-empty"
        />
      ) : (
        <>
          <View style={[styles.list, styles.cards]}>
            {people.map((card) => (
              <PersonCard
                key={card.id}
                card={card}
                lastUsed={draft.lastUsed[card.id]}
                onPress={() => router.push(`/memory/${card.id}`)}
              />
            ))}
          </View>
          <Text style={styles.footnote}>Private to your account. You choose what gets saved.</Text>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  // The Screen's own 16 gap is off: this screen sets every distance itself.
  content: { gap: 0 },
  header: { flexDirection: "row", alignItems: "flex-start", gap: 8, paddingTop: 4 },
  headerTexts: { flex: 1 },
  h1: { ...textStyles.h1, color: colors.text },
  subline: { ...textStyles.bodySmall, color: colors.textSecondary, marginTop: 2 },
  addNarrow: { alignSelf: "flex-start", marginTop: 12 },
  list: { marginTop: 20 },
  cards: { gap: 12 },
  card: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.large,
    padding: 16,
  },
  // The pills are ivory, so the press state fades the card instead of tinting it.
  cardPressed: { opacity: 0.6 },
  cardRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  cardTexts: { flex: 1, minWidth: 0 },
  name: { ...textStyles.cardTitleLarge, color: colors.text },
  stage: { ...textStyles.secondary, color: colors.textSecondary },
  pills: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 12 },
  pill: {
    height: 30,
    maxWidth: "100%",
    paddingHorizontal: 10,
    borderRadius: radius.pill,
    backgroundColor: colors.bg,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  pillText: { flexShrink: 1, fontFamily: fonts.medium, fontSize: 13, lineHeight: 18, color: colors.text },
  lastChat: { ...textStyles.secondarySmall, color: colors.textSecondary, marginTop: 12 },
  footnote: { ...textStyles.secondarySmall, color: colors.textSecondary, marginTop: 16 },
});
