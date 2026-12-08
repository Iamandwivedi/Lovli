// Person sheet, "Who are we texting?" (spec 5.3). One sheet for Reply home,
// Ask Lovli and the tool screens.
//
// Rows: one per saved person, then "Someone new" (opens Add a person) and
// "No one in particular" (clears the selection). Selecting a row only updates
// the selection. The sheet closes on Done or on a tap on the scrim.
//
// Under the list, with a person selected: the per chat notes switch,
// "Add this chat to Aanya's notes". Pass `notes` as null to hide it (Ask Lovli).
import React, { useMemo } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import type { MemoryCard } from "@/src/api/endpoints";
import { Avatar } from "@/src/components/Avatar";
import { Button } from "@/src/components/Button";
import { Icon } from "@/src/components/Icon";
import { NO_ONE_LABEL } from "@/src/components/PersonChip";
import { Sheet } from "@/src/components/Sheet";
import { Switch } from "@/src/components/Switch";
import { useFocusRing } from "@/src/components/focus";
import { haptic } from "@/src/lib/haptics";
import { sortByRecent, stageLine } from "@/src/utils/reply-logic";
import { colors, fontFor, fonts, radius } from "@/src/theme";

const ROW = 60;
const VISIBLE_ROWS = 5;

export const NOTES_OFF_LINE = "Off: I use what's saved, and add nothing new.";
export const NOTES_ON_LINE = "On: I'll suggest notes from this chat, and you approve each one.";

type Props = {
  visible: boolean;
  onClose: () => void;
  people: MemoryCard[];
  selectedId: string | null;
  /** "No one in particular" was chosen on purpose, so it shows as selected. */
  noOneSelected?: boolean;
  onSelect: (id: string) => void;
  onSomeoneNew: () => void;
  onNoOne: () => void;
  /** The per chat notes switch. Null hides the panel. */
  notes?: { on: boolean; onChange: (next: boolean) => void } | null;
};

const Check: React.FC = () => (
  <View style={styles.check}>
    <Icon name="check" size={14} color={colors.onBrand} />
  </View>
);

const Row: React.FC<{
  leading: React.ReactNode;
  title: string;
  titleColor?: string;
  subtitle?: string;
  selected?: boolean;
  last?: boolean;
  onPress: () => void;
  accessibilityLabel: string;
  testID?: string;
}> = ({ leading, title, titleColor, subtitle, selected = false, last = false, onPress, accessibilityLabel, testID }) => {
  const { focusProps, ringStyle } = useFocusRing();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected, checked: selected }}
      accessibilityLabel={accessibilityLabel}
      testID={testID}
      {...focusProps}
      style={({ pressed }) => [styles.row, !last && styles.rowDivider, pressed && styles.pressed, ringStyle]}
    >
      {leading}
      <View style={styles.rowTexts}>
        <Text
          style={[
            styles.name,
            { fontFamily: fontFor(title, selected ? "bold" : "semibold") },
            titleColor ? { color: titleColor } : null,
          ]}
          numberOfLines={1}
        >
          {title}
        </Text>
        {subtitle ? (
          <Text style={[styles.second, { fontFamily: fontFor(subtitle) }]} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {selected ? <Check /> : null}
    </Pressable>
  );
};

export const PersonSheet: React.FC<Props> = ({
  visible,
  onClose,
  people,
  selectedId,
  noOneSelected = false,
  onSelect,
  onSomeoneNew,
  onNoOne,
  notes = null,
}) => {
  const ordered = useMemo(() => sortByRecent(people), [people]);
  const selected = selectedId ? people.find((c) => c.id === selectedId) || null : null;

  const choose = (fn: () => void) => () => {
    haptic.selection();
    fn();
  };

  return (
    <Sheet visible={visible} onClose={onClose} title="Who are we texting?" testID="person-picker-sheet">
      <ScrollView
        style={{ maxHeight: ROW * VISIBLE_ROWS + 30 }}
        showsVerticalScrollIndicator={false}
        bounces={false}
        keyboardShouldPersistTaps="handled"
        accessibilityRole="radiogroup"
      >
        {ordered.map((card) => {
          const isSelected = card.id === selectedId;
          const line = stageLine(card);
          return (
            <Row
              key={card.id}
              leading={<Avatar name={card.nickname} id={card.id} size={40} />}
              title={card.nickname}
              subtitle={line || undefined}
              selected={isSelected}
              onPress={choose(() => onSelect(card.id))}
              accessibilityLabel={line ? `${card.nickname}. ${line}` : card.nickname}
              testID={`picker-person-${card.id}`}
            />
          );
        })}
        <Row
          leading={
            <View style={[styles.circle, styles.circleNew]}>
              <Icon name="plus" size={18} color={colors.brand} />
            </View>
          }
          title="Someone new"
          titleColor={colors.brand}
          onPress={choose(onSomeoneNew)}
          accessibilityLabel="Someone new. Adds a person."
          testID="picker-someone-new"
        />
        <Row
          leading={
            <View style={[styles.circle, styles.circleNoOne]}>
              <Icon name="user" size={18} color={colors.textSecondary} />
            </View>
          }
          title={NO_ONE_LABEL}
          subtitle="I won't use anyone's notes"
          selected={!selectedId && noOneSelected}
          last
          onPress={choose(onNoOne)}
          accessibilityLabel={`${NO_ONE_LABEL}. I won't use anyone's notes`}
          testID="picker-no-one"
        />
      </ScrollView>

      {notes && selected ? (
        <View style={styles.notes} testID="chat-notes-panel">
          <View style={styles.notesTexts}>
            <Text style={[styles.notesTitle, { fontFamily: fontFor(selected.nickname, "semibold") }]}>
              {`Add this chat to ${selected.nickname}'s notes`}
            </Text>
            <Text style={styles.notesLine}>{notes.on ? NOTES_ON_LINE : NOTES_OFF_LINE}</Text>
          </View>
          <Switch
            value={notes.on}
            onValueChange={notes.onChange}
            accessibilityLabel={`Add this chat to ${selected.nickname}'s notes`}
            testID="chat-notes-switch"
          />
        </View>
      ) : null}

      <Button label="Done" onPress={onClose} style={styles.done} testID="person-sheet-done" />
    </Sheet>
  );
};

const styles = StyleSheet.create({
  row: { minHeight: ROW, flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 8 },
  rowDivider: { borderBottomWidth: 1, borderBottomColor: colors.border },
  pressed: { opacity: 0.7 },
  rowTexts: { flex: 1, minWidth: 0 },
  name: { fontSize: 16, lineHeight: 22, color: colors.text },
  second: { fontSize: 13, lineHeight: 18, color: colors.textSecondary },
  check: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.brand,
    alignItems: "center",
    justifyContent: "center",
  },
  circle: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  circleNew: { borderWidth: 1, borderStyle: "dashed", borderColor: colors.inputEdge },
  circleNoOne: { backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.border },
  notes: {
    marginTop: 12,
    padding: 14,
    borderRadius: radius.input,
    backgroundColor: colors.bg,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  notesTexts: { flex: 1, minWidth: 0 },
  notesTitle: { fontSize: 15, lineHeight: 21, color: colors.text },
  notesLine: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.textSecondary, marginTop: 2 },
  done: { marginTop: 16 },
});
