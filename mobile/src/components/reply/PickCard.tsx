// Reply cards for the Your replies screen (spec 5.5).
//
// PickCard is "Lovli's pick": a brand tint block, radius 20, padding 18.
// "Lovli's pick" on the left and the tone label on the right, the reply in
// 19 / 600, then "Copy reply", "Edit" and the regenerate icon button.
//
// AltReplyCard is one of the "Other ways to say it" cards: a white card with
// the tone label, the reply in 16 / 1.5, and plain copy and edit icon buttons.
import React from "react";
import { StyleProp, StyleSheet, Text, View, ViewStyle } from "react-native";
import { Button } from "@/src/components/Button";
import { Card } from "@/src/components/Card";
import { PICK_LABEL } from "@/src/components/ChatBubble";
import { IconButton } from "@/src/components/IconButton";
import { colors, fontFor, fonts, radius } from "@/src/theme";

type PickProps = {
  text: string;
  /** Tone label from `reply_labels`, for example "Playful". */
  tone?: string;
  onCopy: () => void;
  onEdit: () => void;
  onRegenerate: () => void;
  /** Lock the actions while a new set is being written. */
  busy?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

export const PickCard: React.FC<PickProps> = ({
  text,
  tone,
  onCopy,
  onEdit,
  onRegenerate,
  busy = false,
  style,
  testID,
}) => (
  <View style={[styles.pick, style]} testID={testID}>
    <View style={styles.pickHeader}>
      <Text style={styles.pickLabel}>{PICK_LABEL}</Text>
      {tone ? <Text style={styles.pickTone}>{tone}</Text> : null}
    </View>
    <Text style={[styles.pickText, { fontFamily: fontFor(text, "semibold") }]} selectable>
      {text}
    </Text>
    <View style={styles.pickActions}>
      <Button
        label="Copy reply"
        iconLeft="copy"
        size="small"
        onPress={onCopy}
        disabled={busy}
        style={styles.copy}
        testID={testID ? `${testID}-copy` : undefined}
      />
      <Button
        label="Edit"
        iconLeft="pencil"
        variant="secondary"
        size="small"
        onPress={onEdit}
        disabled={busy}
        style={styles.edit}
        testID={testID ? `${testID}-edit` : undefined}
      />
      <IconButton
        icon="refresh"
        variant="outlined"
        accessibilityLabel="Regenerate this reply"
        onPress={onRegenerate}
        disabled={busy}
        testID={testID ? `${testID}-regenerate` : undefined}
      />
    </View>
  </View>
);

type AltProps = {
  text: string;
  tone?: string;
  onCopy: () => void;
  onEdit: () => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

export const AltReplyCard: React.FC<AltProps> = ({ text, tone, onCopy, onEdit, style, testID }) => (
  <Card style={style} testID={testID}>
    <View style={styles.altRow}>
      <View style={styles.altTexts}>
        {tone ? <Text style={styles.altTone}>{tone}</Text> : null}
        <Text style={[styles.altText, { fontFamily: fontFor(text) }]} selectable>
          {text}
        </Text>
      </View>
      <View style={styles.altActions}>
        <IconButton
          icon="copy"
          accessibilityLabel="Copy this reply"
          color={colors.textSecondary}
          iconSize={19}
          onPress={onCopy}
          testID={testID ? `${testID}-copy` : undefined}
        />
        <IconButton
          icon="pencil"
          accessibilityLabel="Edit this reply"
          color={colors.textSecondary}
          iconSize={19}
          onPress={onEdit}
          testID={testID ? `${testID}-edit` : undefined}
        />
      </View>
    </View>
  </Card>
);

const styles = StyleSheet.create({
  pick: { backgroundColor: colors.brandTint, borderRadius: radius.large, padding: 18 },
  pickHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  pickLabel: { fontFamily: fonts.bold, fontSize: 13.5, lineHeight: 18, color: colors.brand },
  pickTone: { fontFamily: fonts.semibold, fontSize: 12.5, lineHeight: 17, color: colors.textSecondary },
  pickText: { fontSize: 19, lineHeight: 27.5, color: colors.text, marginTop: 10 },
  pickActions: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 16 },
  copy: { flex: 1, paddingHorizontal: 12 },
  edit: { paddingHorizontal: 16 },

  altRow: { flexDirection: "row", alignItems: "flex-start", gap: 4 },
  altTexts: { flex: 1, minWidth: 0 },
  altTone: { fontFamily: fonts.bold, fontSize: 12.5, lineHeight: 17, color: colors.textSecondary },
  altText: { fontSize: 16, lineHeight: 24, color: colors.text, marginTop: 4 },
  // The buttons are 44 for the tap target. Negative margins keep the card tight.
  altActions: { flexDirection: "row", marginVertical: -6, marginRight: -8 },
});
