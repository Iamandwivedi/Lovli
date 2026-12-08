// The Ask Lovli input row (spec 5.7): a field and a round send button, 8
// apart, bottoms aligned. Field: min height 52, radius 20, white, 1px input
// edge (2px cobalt when focused), padding 14 16, 16 / 22. It grows to five
// lines, then scrolls inside. Send: a 52 cobalt circle with a white arrow.
import React, { useState } from "react";
import { Pressable, StyleProp, StyleSheet, TextInput, View, ViewStyle } from "react-native";
import { Icon } from "@/src/components/Icon";
import { useFocusRing } from "@/src/components/focus";
import { haptic } from "@/src/lib/haptics";
import { colors, fontFor, radius, textScaleCap } from "@/src/theme";

type Props = {
  value: string;
  onChangeText: (text: string) => void;
  onSend: () => void;
  placeholder: string;
  /** Lovli is answering: the button waits, typing is still allowed. */
  busy?: boolean;
  /** Nothing can be sent right now (no connection). Typing is still allowed. */
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
};

const LINE = 22;
const MAX_LINES = 5;

export const AskInput: React.FC<Props> = ({
  value,
  onChangeText,
  onSend,
  placeholder,
  busy = false,
  disabled = false,
  style,
}) => {
  const [focused, setFocused] = useState(false);
  const { focusProps, ringStyle } = useFocusRing();
  const canSend = value.trim().length > 0 && !busy && !disabled;
  const edge = focused ? 2 : 1;
  return (
    <View style={[styles.row, style]}>
      <TextInput
        maxFontSizeMultiplier={textScaleCap.control}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.textSecondary}
        cursorColor={colors.brand}
        selectionColor={colors.brand}
        multiline
        textAlignVertical="center"
        accessibilityLabel={placeholder}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        testID="ask-lovli-input"
        style={[
          styles.field,
          {
            fontFamily: fontFor(value),
            borderWidth: edge,
            borderColor: focused ? colors.brand : colors.inputEdge,
            // The thicker focus edge must not move the text.
            paddingVertical: 14 - edge,
            paddingHorizontal: 16 - edge,
          },
        ]}
      />
      <Pressable
        onPress={() => {
          if (!canSend) return;
          haptic.medium();
          onSend();
        }}
        disabled={!canSend}
        accessibilityRole="button"
        accessibilityLabel="Send"
        accessibilityState={{ disabled: !canSend, busy }}
        testID="ask-lovli-send"
        {...focusProps}
        style={({ pressed }) => [
          styles.send,
          !canSend && styles.sendDisabled,
          pressed && canSend && styles.sendPressed,
          ringStyle,
        ]}
      >
        <Icon name="arrow-up" size={22} color={canSend ? colors.onBrand : colors.disabledText} />
      </Pressable>
    </View>
  );
};

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "flex-end", gap: 8 },
  field: {
    flex: 1,
    minHeight: 52,
    maxHeight: 28 + LINE * MAX_LINES,
    borderRadius: radius.large,
    backgroundColor: colors.surface,
    fontSize: 16,
    lineHeight: LINE,
    color: colors.text,
  },
  send: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.brand,
    alignItems: "center",
    justifyContent: "center",
  },
  sendPressed: { backgroundColor: colors.brandPressed },
  sendDisabled: { backgroundColor: colors.disabledFill },
});
