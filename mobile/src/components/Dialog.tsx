// Confirmation dialog: 320 wide, white, radius 24, padding 22, hairline
// border and the dialog shadow, centred over the scrim. Title 19 / 700.
// Body 14.5 / 1.5 in secondary text, 6 below the title. Two buttons, height
// 46, 8 apart, 18 above them: secondary "Cancel" and the filled confirm
// (negative when the action is destructive).
import React from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { Button } from "@/src/components/Button";
import { colors, fonts, radius, shadows, textScaleCap, textStyles } from "@/src/theme";

type Props = {
  visible: boolean;
  title: string;
  body?: string;
  confirmLabel: string;
  cancelLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
  /** Fill the confirm button with `negative` (delete actions). */
  destructive?: boolean;
  /** Show the loading dots on the confirm button and lock both buttons. */
  loading?: boolean;
  testID?: string;
};

export const Dialog: React.FC<Props> = ({
  visible,
  title,
  body,
  confirmLabel,
  cancelLabel = "Cancel",
  onConfirm,
  onCancel,
  destructive = false,
  loading = false,
  testID,
}) => (
  <Modal
    visible={visible}
    transparent
    animationType="fade"
    statusBarTranslucent
    onRequestClose={onCancel}
  >
    <View style={styles.root}>
      <Pressable
        style={[StyleSheet.absoluteFill, styles.scrim]}
        onPress={loading ? undefined : onCancel}
        accessibilityRole="button"
        accessibilityLabel={cancelLabel}
      />
      <View style={styles.dialog} accessibilityViewIsModal testID={testID}>
        <Text maxFontSizeMultiplier={textScaleCap.heading} style={styles.title} accessibilityRole="header">
          {title}
        </Text>
        {body ? <Text style={styles.body}>{body}</Text> : null}
        <View style={styles.buttons}>
          <Button
            label={cancelLabel}
            variant="secondary"
            size="small"
            onPress={onCancel}
            disabled={loading}
            style={styles.button}
            testID={testID ? `${testID}-cancel` : undefined}
          />
          <Button
            label={confirmLabel}
            variant={destructive ? "destructiveFilled" : "primary"}
            size="small"
            onPress={onConfirm}
            loading={loading}
            style={styles.button}
            testID={testID ? `${testID}-confirm` : undefined}
          />
        </View>
      </View>
    </View>
  </Modal>
);

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: "center", justifyContent: "center", padding: 20 },
  scrim: { backgroundColor: colors.scrim },
  dialog: {
    width: "100%",
    maxWidth: 320,
    backgroundColor: colors.surface,
    borderRadius: radius.dialog,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 22,
    ...shadows.dialog,
  },
  title: { ...textStyles.dialogTitle, color: colors.text },
  body: {
    fontFamily: fonts.regular,
    fontSize: 14.5,
    lineHeight: 21.75,
    color: colors.textSecondary,
    marginTop: 6,
  },
  buttons: { flexDirection: "row", gap: 8, marginTop: 18 },
  button: { flex: 1, paddingHorizontal: 12 },
});
