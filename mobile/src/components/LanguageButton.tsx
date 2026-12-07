// Language button, beside "Get replies". Height 52, radius 26, white,
// hairline border, padding 0 14, gap 6: globe 18, the language name in
// 14 / 600, chevron-down 16. Below 360 wide it shows the globe only.
// It opens the "Reply language" sheet.
import React from "react";
import { Pressable, StyleProp, StyleSheet, Text, ViewStyle, useWindowDimensions } from "react-native";
import { Icon } from "@/src/components/Icon";
import { useFocusRing } from "@/src/components/focus";
import { colors, fontFor, radius, textScaleCap } from "@/src/theme";

type Props = {
  /** The label shown, for example "Hinglish". */
  language: string;
  onPress: () => void;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

export const LanguageButton: React.FC<Props> = ({ language, onPress, disabled = false, style, testID }) => {
  const { width } = useWindowDimensions();
  const { focusProps, ringStyle } = useFocusRing();
  const compact = width < 360;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={`Reply language: ${language}`}
      accessibilityState={{ disabled }}
      {...focusProps}
      style={({ pressed }) => [styles.button, pressed && styles.pressed, ringStyle, style]}
    >
      <Icon name="globe" size={18} color={colors.textSecondary} />
      {compact ? null : (
        <>
          <Text maxFontSizeMultiplier={textScaleCap.control} style={[styles.label, { fontFamily: fontFor(language, "semibold") }]} numberOfLines={1}>
            {language}
          </Text>
          <Icon name="chevron-down" size={16} color={colors.textSecondary} />
        </>
      )}
    </Pressable>
  );
};

const styles = StyleSheet.create({
  button: {
    height: 52,
    paddingHorizontal: 14,
    borderRadius: radius.button,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  pressed: { backgroundColor: colors.bg },
  label: { fontSize: 14, lineHeight: 20, color: colors.text },
});
