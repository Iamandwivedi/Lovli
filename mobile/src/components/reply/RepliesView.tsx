// The body of Your replies (spec 5.5), also used by the example flow.
// Top to bottom: the context line, Lovli's pick, "Other ways to say it", the
// "Make Lovli's pick..." chips, "Why these replies work", then the actions.
// The pick is the middle reply (decision 2). Each card keeps its place in the
// server's list as its index, so the copy and edit events are unchanged.
import React, { useEffect, useRef, useState } from "react";
import { Animated, Pressable, StyleSheet, Text, View } from "react-native";
import type { ReplyInsight } from "@/src/api/endpoints";
import { Card } from "@/src/components/Card";
import { Chip } from "@/src/components/Chip";
import { Icon, IconName } from "@/src/components/Icon";
import { SectionLabel } from "@/src/components/SectionLabel";
import { useFocusRing } from "@/src/components/focus";
import { AltReplyCard, PickCard } from "@/src/components/reply/PickCard";
import { useReduceMotion } from "@/src/hooks/useReduceMotion";
import { alternativeIndices, joinSentences, pickIndex, replyToneLabel } from "@/src/utils/reply-logic";
import { colors, fontFor, fonts, motion } from "@/src/theme";

export const TONE_CHIPS = ["Funnier", "Shorter", "More flirty", "More natural"] as const;

type Props = {
  /** A stable id for this set, so edits reset when a new set arrives. */
  setId: string;
  replies: string[];
  labels?: string[] | null;
  /** Already validated with `safeInsight`. Null hides the card. */
  insight: ReplyInsight | null;
  /** "For Aanya · Hinglish · replying to ...". Empty hides the line. */
  contextLine?: string;
  /** Sits above the context line, for example the "Example chat" badge. */
  header?: React.ReactNode;
  onCopy: (text: string, index: number) => void;
  onEditCommitted?: (index: number, original: string, edited: string) => void;
  /** Leave out to hide the regenerate button and the tone chips. */
  onRegenerate?: () => void;
  onTone?: (tone: string) => void;
  /** Shown under the chips. Hidden on the paid plan. */
  showChangeCost?: boolean;
  /** The actions under the insight card. */
  actions?: { icon: IconName; label: string; onPress: () => void; disabled?: boolean; testID?: string }[];
  /** After everything else, for example the example flow's closing button. */
  footer?: React.ReactNode;
};

const WhyCard: React.FC<{ insight: ReplyInsight }> = ({ insight }) => {
  const [open, setOpen] = useState(false);
  const reduceMotion = useReduceMotion();
  const { focusProps, ringStyle } = useFocusRing();
  const fade = useRef(new Animated.Value(0)).current;
  const slide = useRef(new Animated.Value(8)).current;

  useEffect(() => {
    if (!open) return;
    if (reduceMotion) {
      fade.setValue(1);
      slide.setValue(0);
      return;
    }
    fade.setValue(0);
    slide.setValue(8);
    Animated.parallel([
      Animated.timing(fade, { toValue: 1, duration: motion.fade, useNativeDriver: true }),
      Animated.timing(slide, { toValue: 0, duration: motion.fade, useNativeDriver: true }),
    ]).start();
  }, [fade, open, reduceMotion, slide]);

  const noticing = joinSentences(insight.noticing || []);
  const blocks = [
    { heading: "What Lovli notices", body: noticing },
    { heading: "What this might mean", body: insight.whats_going_on.trim() },
    { heading: "What you could do next", body: insight.wingman_advice.trim() },
  ].filter((b) => b.body);

  return (
    <Card padded={false} style={styles.why} testID="insight-card">
      <Pressable
        onPress={() => setOpen((o) => !o)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel="Why these replies work"
        testID="insight-why"
        {...focusProps}
        style={[styles.whyHeader, ringStyle]}
      >
        <Text style={styles.whyTitle}>Why these replies work</Text>
        <Icon name={open ? "chevron-up" : "chevron-down"} size={20} color={colors.textSecondary} />
      </Pressable>
      {open ? (
        <Animated.View style={{ opacity: fade, transform: [{ translateY: slide }] }}>
          {blocks.map((b) => (
            <View key={b.heading} style={styles.whyBlock}>
              <Text style={styles.whyHeading} accessibilityRole="header">
                {b.heading}
              </Text>
              <Text style={[styles.whyBody, { fontFamily: fontFor(b.body) }]}>{b.body}</Text>
            </View>
          ))}
        </Animated.View>
      ) : null}
    </Card>
  );
};

const ActionRow: React.FC<{
  icon: IconName;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  testID?: string;
}> = ({ icon, label, onPress, disabled = false, testID }) => {
  const { focusProps, ringStyle } = useFocusRing();
  const color = disabled ? colors.disabledText : colors.brand;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      accessibilityLabel={label}
      testID={testID}
      {...focusProps}
      style={({ pressed }) => [styles.action, pressed && styles.pressed, ringStyle]}
    >
      <Icon name={icon} size={20} color={color} />
      <Text style={[styles.actionLabel, { color, fontFamily: fontFor(label, "semibold") }]}>{label}</Text>
    </Pressable>
  );
};

export const RepliesView: React.FC<Props> = ({
  setId,
  replies,
  labels,
  insight,
  contextLine,
  header,
  onCopy,
  onEditCommitted,
  onRegenerate,
  onTone,
  showChangeCost = true,
  actions = [],
  footer,
}) => {
  const pick = pickIndex(replies);
  const others = alternativeIndices(replies);

  return (
    <View testID="reply-results-block">
      {header}
      {contextLine ? (
        <Text style={[styles.context, { fontFamily: fontFor(contextLine) }]} testID="reply-context-line">
          {contextLine}
        </Text>
      ) : null}

      {replies[pick] ? (
        <PickCard
          key={`${setId}-${pick}`}
          text={replies[pick]}
          tone={replyToneLabel(labels, pick)}
          index={pick}
          onCopy={(text) => onCopy(text, pick)}
          onEditCommitted={onEditCommitted ? (o, e) => onEditCommitted(pick, o, e) : undefined}
          onRegenerate={onRegenerate}
        />
      ) : null}

      {others.length > 0 ? (
        <View style={styles.section}>
          <SectionLabel>Other ways to say it</SectionLabel>
          <View style={styles.others}>
            {others.map((i) => (
              <AltReplyCard
                key={`${setId}-${i}`}
                text={replies[i]}
                tone={replyToneLabel(labels, i)}
                index={i}
                onCopy={(text) => onCopy(text, i)}
                onEditCommitted={onEditCommitted ? (o, e) => onEditCommitted(i, o, e) : undefined}
              />
            ))}
          </View>
        </View>
      ) : null}

      {onTone ? (
        <View style={styles.section}>
          <SectionLabel>{"Make Lovli's pick..."}</SectionLabel>
          <View style={styles.chips}>
            {TONE_CHIPS.map((tone) => (
              <Chip key={tone} label={tone} onPress={() => onTone(tone)} testID={`tone-${tone}`} />
            ))}
          </View>
          {showChangeCost ? (
            <Text style={styles.cost}>Each change uses 1 of your daily replies.</Text>
          ) : null}
        </View>
      ) : null}

      {insight ? <WhyCard key={setId} insight={insight} /> : null}

      {actions.length > 0 ? (
        <View style={styles.actions} testID="result-actions">
          {actions.map((a) => (
            <ActionRow key={a.label} {...a} />
          ))}
        </View>
      ) : null}

      {footer}
    </View>
  );
};

const styles = StyleSheet.create({
  context: { fontSize: 13.5, lineHeight: 19, color: colors.textSecondary, marginBottom: 12 },
  section: { marginTop: 20 },
  others: { gap: 10 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  cost: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 19.5, color: colors.textSecondary, marginTop: 8 },
  why: { marginTop: 16, paddingHorizontal: 16 },
  whyHeader: { minHeight: 56, flexDirection: "row", alignItems: "center", gap: 10 },
  whyTitle: { flex: 1, fontFamily: fonts.bold, fontSize: 16, lineHeight: 22, color: colors.text },
  whyBlock: { paddingVertical: 12, borderTopWidth: 1, borderTopColor: colors.border },
  whyHeading: { fontFamily: fonts.bold, fontSize: 14, lineHeight: 20, color: colors.text },
  whyBody: { fontSize: 15, lineHeight: 23.25, color: colors.text, marginTop: 4 },
  actions: { marginTop: 12 },
  action: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 12 },
  pressed: { opacity: 0.7 },
  actionLabel: { fontSize: 15, lineHeight: 21, flexShrink: 1 },
});
