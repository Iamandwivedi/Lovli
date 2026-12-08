// The result of a tool (spec 5.9, drawn for Decode and shared by the rest).
//
// Top to bottom: the "Overall read" card (the headline, and for Decode the
// three segment meter and its caption), "Good signs", "Worth watching",
// "Also worth knowing", "What you could do next", the replies as white reply
// cards, then a flexible gap and the buttons.
//
// The meter is qualitative: three segments and a word, never a percentage
// or a score. The active segment is named in text as well as coloured.
//
// It is presentational. The screen decides what the buttons do.
import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { Button } from "@/src/components/Button";
import { Card } from "@/src/components/Card";
import { Icon, IconName } from "@/src/components/Icon";
import { SectionLabel } from "@/src/components/SectionLabel";
import { AltReplyCard } from "@/src/components/reply/PickCard";
import { METER_LABELS, ToolResultView as ResultView } from "@/src/utils/tool-logic";
import { colors, fontFor, fonts, textScaleCap, textStyles } from "@/src/theme";

type Props = {
  view: ResultView;
  /** A stable id for this result, so edits reset when a new one arrives. */
  setId: string;
  /** The replies come straight after the headline ("Improve my text"). */
  repliesFirst?: boolean;
  /** The card's label and the heading for positive points. */
  headings?: { read: string; good: string };
  onCopy: (text: string, index: number) => void;
  onEditCommitted?: (index: number, original: string, edited: string) => void;
  /** The filled button: "Write me a reply" or "Ask Lovli about this". */
  primary?: { label: string; onPress: () => void; testID?: string } | null;
  /** "Save to Aanya's notes". Shown only with a person selected. */
  save?: { label: string; done: boolean; onPress: () => void; testID?: string } | null;
  /** Names the card for tests: the ids from before the redesign are kept. */
  cardTestID?: string;
};

const Meter: React.FC<{ active: 0 | 1 | 2 }> = ({ active }) => (
  <View
    style={styles.meter}
    accessible
    accessibilityRole="text"
    accessibilityLabel={`${METER_LABELS[active]}. The scale is ${METER_LABELS.join(", ")}.`}
    testID="tool-meter"
  >
    {METER_LABELS.map((label, i) => (
      <View key={label} style={styles.segment}>
        <View style={[styles.bar, i === active && styles.barActive]} />
        <Text
          style={[styles.segmentLabel, i === active && styles.segmentLabelActive]}
          testID={i === active ? "tool-meter-active" : undefined}
        >
          {label}
        </Text>
      </View>
    ))}
  </View>
);

const Rows: React.FC<{ title: string; icon: IconName; color: string; items: string[]; testID: string }> = ({
  title,
  icon,
  color,
  items,
  testID,
}) =>
  items.length > 0 ? (
    <View style={styles.section} testID={testID}>
      <SectionLabel>{title}</SectionLabel>
      <View style={styles.rows}>
        {items.map((item, i) => (
          <View key={i} style={styles.row}>
            <View style={styles.rowIcon}>
              <Icon name={icon} size={18} color={color} />
            </View>
            <Text style={[styles.rowText, { fontFamily: fontFor(item) }]}>{item}</Text>
          </View>
        ))}
      </View>
    </View>
  ) : null;

export const ToolResultView: React.FC<Props> = ({
  view,
  setId,
  repliesFirst = false,
  headings = { read: "Overall read", good: "Good signs" },
  onCopy,
  onEditCommitted,
  primary,
  save,
  cardTestID = "tool-read-card",
}) => {
  const replies =
    view.replies.length > 0 ? (
      <View style={styles.section} testID="tool-replies">
        <SectionLabel>You could send</SectionLabel>
        <View style={styles.replies}>
          {view.replies.map((reply, i) => (
            <AltReplyCard
              key={`${setId}-${i}`}
              text={reply}
              index={i}
              onCopy={(text) => onCopy(text, i)}
              onEditCommitted={onEditCommitted ? (original, edited) => onEditCommitted(i, original, edited) : undefined}
            />
          ))}
        </View>
      </View>
    ) : null;

  return (
    <View style={styles.root} testID="tool-result">
      <Card padded={false} style={styles.read} testID={cardTestID}>
        <Text style={styles.readLabel}>{headings.read}</Text>
        <Text maxFontSizeMultiplier={textScaleCap.heading}
          style={[styles.headline, { fontFamily: fontFor(view.headline, "bold") }]}
          accessibilityRole="header"
          testID="tool-headline"
        >
          {view.headline}
        </Text>
        {view.meter !== null ? <Meter active={view.meter} /> : null}
        {view.caption ? (
          <Text style={[styles.caption, { fontFamily: fontFor(view.caption) }]} testID="tool-caption">
            {view.caption}
          </Text>
        ) : null}
      </Card>

      {repliesFirst ? replies : null}

      <Rows title={headings.good} icon="check" color={colors.positive} items={view.good} testID="tool-good" />
      <Rows
        title="Worth watching"
        icon="alert-triangle"
        color={colors.caution}
        items={view.watch}
        testID="tool-watch"
      />
      <Rows title="Also worth knowing" icon="info" color={colors.textSecondary} items={view.also} testID="tool-also" />

      {view.next.length > 0 ? (
        <View style={styles.section} testID="tool-next">
          <SectionLabel>What you could do next</SectionLabel>
          <Card padded={false} style={styles.next}>
            {view.next.map((step, i) => (
              <View key={i} style={styles.step}>
                {view.next.length > 1 ? <Text style={styles.stepNumber}>{`${i + 1}.`}</Text> : null}
                <Text style={[styles.stepText, { fontFamily: fontFor(step) }]}>{step}</Text>
              </View>
            ))}
          </Card>
        </View>
      ) : null}

      {repliesFirst ? null : replies}

      {/* A flexible gap pins the buttons low on a short result. */}
      <View style={styles.gap} />
      {primary ? <Button label={primary.label} onPress={primary.onPress} testID={primary.testID} /> : null}
      {save ? (
        <Button
          label={save.label}
          variant="text"
          iconLeft={save.done ? "check" : "bookmark"}
          onPress={save.onPress}
          disabled={save.done}
          style={primary ? styles.save : undefined}
          testID={save.testID}
        />
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flexGrow: 1 },
  read: { padding: 18 },
  readLabel: { fontFamily: fonts.bold, fontSize: 13.5, lineHeight: 19, color: colors.textSecondary },
  headline: { ...textStyles.h2Result, color: colors.text, marginTop: 4 },
  meter: { flexDirection: "row", gap: 6, marginTop: 14 },
  segment: { flex: 1, minWidth: 0 },
  bar: { height: 6, borderRadius: 3, backgroundColor: colors.border },
  barActive: { backgroundColor: colors.brand },
  segmentLabel: { fontFamily: fonts.medium, fontSize: 12, lineHeight: 16, color: colors.textSecondary, marginTop: 6 },
  segmentLabelActive: { fontFamily: fonts.bold, color: colors.text },
  caption: { fontSize: 13, lineHeight: 19.5, color: colors.textSecondary, marginTop: 12 },
  section: { marginTop: 20 },
  rows: { gap: 10 },
  row: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  rowIcon: { paddingTop: 2 },
  rowText: { flex: 1, fontSize: 15, lineHeight: 22.5, color: colors.text },
  next: { padding: 16, gap: 10 },
  step: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  stepNumber: { fontFamily: fonts.bold, fontSize: 15.5, lineHeight: 24, color: colors.text, minWidth: 18 },
  stepText: { flex: 1, fontSize: 15.5, lineHeight: 24, color: colors.text },
  replies: { gap: 10 },
  gap: { flexGrow: 1, minHeight: 20 },
  save: { marginTop: 4 },
});
