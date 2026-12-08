// Reply cards for the Your replies screen (spec 5.5).
//
// PickCard is "Lovli's pick": a brand tint block, radius 20, padding 18.
// "Lovli's pick" on the left and the tone label on the right, the reply in
// 19 / 600, then "Copy reply", "Edit" and the regenerate icon button.
//
// AltReplyCard is one of the "Other ways to say it" cards: a white card with
// the tone label, the reply in 16 / 1.5, and plain copy and edit icon buttons.
//
// Editing happens in place: "Edit" turns the reply into a text field and the
// button into "Done". Copying always copies what is on screen, edits
// included, and an edit is reported once, when it is finished.
import React, { useRef, useState } from "react";
import { StyleProp, StyleSheet, Text, TextInput, View, ViewStyle, useWindowDimensions } from "react-native";
import { Button } from "@/src/components/Button";
import { Card } from "@/src/components/Card";
import { PICK_LABEL } from "@/src/components/ChatBubble";
import { IconButton } from "@/src/components/IconButton";
import { haptic } from "@/src/lib/haptics";
import { colors, fontFor, fonts, radius } from "@/src/theme";
import { pickActionsStacked } from "@/src/utils/reply-logic";

type Shared = {
  text: string;
  /** Tone label from `reply_labels`, for example "Playful". */
  tone?: string;
  /** Position in the server's list. Names the testIDs, as before. */
  index?: number;
  /** Gets the text as it stands, edits included. */
  onCopy: (text: string) => void;
  /** Called once per finished edit that changed the text. */
  onEditCommitted?: (original: string, edited: string) => void;
  style?: StyleProp<ViewStyle>;
};

const useEditableReply = (text: string, onEditCommitted?: Shared["onEditCommitted"]) => {
  const [value, setValue] = useState(text);
  const [editing, setEditing] = useState(false);
  const lastCommitted = useRef(text);

  const commit = () => {
    if (value !== lastCommitted.current) {
      lastCommitted.current = value;
      onEditCommitted?.(text, value);
    }
  };
  const toggleEdit = () => {
    haptic.selection();
    if (editing) commit(); // "Done" means the edit is final.
    setEditing(!editing);
  };
  return { value, setValue, editing, toggleEdit, commit };
};

type PickProps = Shared & {
  /** Leave out to hide the regenerate button (the example flow). */
  onRegenerate?: () => void;
  /** Lock the actions while a new set is being written. */
  busy?: boolean;
};

export const PickCard: React.FC<PickProps> = ({
  text,
  tone,
  index = 0,
  onCopy,
  onEditCommitted,
  onRegenerate,
  busy = false,
  style,
}) => {
  const { value, setValue, editing, toggleEdit, commit } = useEditableReply(text, onEditCommitted);
  const { width, fontScale } = useWindowDimensions();
  const stacked = pickActionsStacked(width, fontScale);
  return (
    <View style={[styles.pick, style]} testID={`reply-card-${index}`}>
      <View style={styles.pickHeader}>
        <Text style={styles.pickLabel}>{PICK_LABEL}</Text>
        {tone ? (
          <Text style={styles.pickTone} testID={`reply-tone-label-${index}`}>
            {tone}
          </Text>
        ) : null}
      </View>
      {editing ? (
        <TextInput
          value={value}
          onChangeText={setValue}
          multiline
          autoFocus
          cursorColor={colors.brand}
          selectionColor={colors.brand}
          accessibilityLabel="Edit reply"
          testID={`reply-edit-input-${index}`}
          style={[styles.pickText, styles.editField, { fontFamily: fontFor(value, "semibold") }]}
        />
      ) : (
        <Text
          style={[styles.pickText, { fontFamily: fontFor(value, "semibold") }]}
          selectable
          testID={`reply-text-${index}`}
        >
          {value}
        </Text>
      )}
      <View style={[styles.pickActions, stacked && styles.pickActionsStacked]}>
        <Button
          label="Copy reply"
          iconLeft="copy"
          size="small"
          onPress={() => {
            commit();
            onCopy(value);
          }}
          disabled={busy || !value.trim()}
          style={stacked ? styles.copyStacked : styles.copy}
          testID={`reply-copy-${index}`}
        />
        <Button
          label={editing ? "Done" : "Edit"}
          iconLeft={editing ? "check" : "pencil"}
          variant="secondary"
          size="small"
          onPress={toggleEdit}
          disabled={busy}
          accessibilityLabel={editing ? "Done editing" : "Edit this reply"}
          style={stacked ? styles.editStacked : styles.edit}
          testID={`reply-edit-${index}`}
        />
        {onRegenerate ? (
          <IconButton
            icon="refresh"
            variant="outlined"
            accessibilityLabel="Regenerate this reply"
            onPress={onRegenerate}
            disabled={busy}
            testID="reply-regenerate"
          />
        ) : null}
      </View>
    </View>
  );
};

export const AltReplyCard: React.FC<Shared> = ({ text, tone, index = 0, onCopy, onEditCommitted, style }) => {
  const { value, setValue, editing, toggleEdit, commit } = useEditableReply(text, onEditCommitted);
  return (
    <Card style={style} testID={`reply-card-${index}`}>
      <View style={styles.altRow}>
        <View style={styles.altTexts}>
          {tone ? (
            <Text style={styles.altTone} testID={`reply-tone-label-${index}`}>
              {tone}
            </Text>
          ) : null}
          {editing ? (
            <TextInput
              value={value}
              onChangeText={setValue}
              multiline
              autoFocus
              cursorColor={colors.brand}
              selectionColor={colors.brand}
              accessibilityLabel="Edit reply"
              testID={`reply-edit-input-${index}`}
              style={[styles.altText, styles.editField, { fontFamily: fontFor(value) }]}
            />
          ) : (
            <Text style={[styles.altText, { fontFamily: fontFor(value) }]} selectable testID={`reply-text-${index}`}>
              {value}
            </Text>
          )}
        </View>
        <View style={styles.altActions}>
          <IconButton
            icon="copy"
            accessibilityLabel="Copy this reply"
            color={colors.textSecondary}
            iconSize={19}
            onPress={() => {
              commit();
              onCopy(value);
            }}
            disabled={!value.trim()}
            testID={`reply-copy-${index}`}
          />
          <IconButton
            icon={editing ? "check" : "pencil"}
            accessibilityLabel={editing ? "Done editing" : "Edit this reply"}
            color={editing ? colors.brand : colors.textSecondary}
            iconSize={19}
            onPress={toggleEdit}
            testID={`reply-edit-${index}`}
          />
        </View>
      </View>
    </Card>
  );
};

const styles = StyleSheet.create({
  pick: { backgroundColor: colors.brandTint, borderRadius: radius.large, padding: 18 },
  pickHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  pickLabel: { fontFamily: fonts.bold, fontSize: 13.5, lineHeight: 18, color: colors.brand },
  pickTone: { fontFamily: fonts.semibold, fontSize: 12.5, lineHeight: 17, color: colors.textSecondary },
  pickText: { fontSize: 19, lineHeight: 27.5, color: colors.text, marginTop: 10 },
  pickActions: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 16 },
  copy: { flex: 1, paddingHorizontal: 12 },
  edit: { paddingHorizontal: 16 },
  // On a narrow phone, or with large text: "Copy reply" takes the first row
  // and "Edit" fills the second beside the regenerate button.
  pickActionsStacked: { flexWrap: "wrap" },
  copyStacked: { flexBasis: "100%", flexGrow: 0, flexShrink: 0, paddingHorizontal: 12 },
  editStacked: { flex: 1, paddingHorizontal: 16 },
  // The reply while it is being edited: a white field with a cobalt edge.
  editField: {
    backgroundColor: colors.surface,
    borderWidth: 2,
    borderColor: colors.brand,
    borderRadius: radius.small,
    paddingVertical: 8,
    paddingHorizontal: 10,
    textAlignVertical: "top",
  },

  altRow: { flexDirection: "row", alignItems: "flex-start", gap: 4 },
  altTexts: { flex: 1, minWidth: 0 },
  altTone: { fontFamily: fonts.bold, fontSize: 12.5, lineHeight: 17, color: colors.textSecondary },
  altText: { fontSize: 16, lineHeight: 24, color: colors.text, marginTop: 4 },
  // The buttons are 44 for the tap target. Negative margins keep the card tight.
  altActions: { flexDirection: "row", marginVertical: -6, marginRight: -8 },
});
