// Inline link button: min height 44, padding 0 6, 14 / 700 in cobalt.
// "Cancel", "Replace", "Try again", "Remove", "Open settings".
import React from "react";
import { Pressable, StyleProp, StyleSheet, Text, ViewStyle } from "react-native";
import { Icon, IconName } from "@/src/components/Icon";
import { useFocusRing } from "@/src/components/focus";
import { colors, textScaleCap, textStyles } from "@/src/theme";

type Props = {
  label: string;
  onPress: () => void;
  /** A trailing icon, 16, for example arrow-right on "Try an example". */
  iconRight?: IconName;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  accessibilityLabel?: string;
};

export const LinkButton: React.FC<Props> = ({
  label,
  onPress,
  iconRight,
  disabled = false,
  style,
  testID,
  accessibilityLabel,
}) => {
  const { focusProps, ringStyle } = useFocusRing();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || label}
      accessibilityState={{ disabled }}
      {...focusProps}
      style={[styles.link, ringStyle, style]}
    >
      {({ pressed }) => {
        const color = disabled ? colors.disabledText : pressed ? colors.brandPressed : colors.brand;
        return (
          <>
            <Text maxFontSizeMultiplier={textScaleCap.control} style={[textStyles.link, { color }]}>{label}</Text>
            {iconRight ? <Icon name={iconRight} size={16} color={color} /> : null}
          </>
        );
      }}
    </Pressable>
  );
};

const styles = StyleSheet.create({
  link: {
    minHeight: 44,
    paddingHorizontal: 6,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: 8,
  },
});
