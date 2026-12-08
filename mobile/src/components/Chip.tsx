// Chip: height 44, pill, padding 0 14, 14 / 500, white fill, hairline border.
// Selected: brand tint fill, cobalt border, cobalt label at 600 and a leading
// check, so selection never rests on colour alone. A tap fires the selection
// haptic. Press feedback is a colour change only.
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Icon } from "@/src/components/Icon";
import { useFocusRing } from "@/src/components/focus";
import { haptic } from "@/src/lib/haptics";
import { colors, fontFor, radius, textScaleCap, textStyles } from "@/src/theme";

type Props = {
  label: string;
  selected?: boolean;
  onPress: () => void;
  testID?: string;
  /** "sm" is the older compact chip (36 high, with slop up to a 44 target). */
  size?: "sm" | "md";
  /** Optional leading element. A selected chip shows the check instead. */
  leading?: React.ReactNode;
  accessibilityLabel?: string;
  /** Skip the selection haptic (e.g. when the parent fires its own). */
  silent?: boolean;
};

export const Chip: React.FC<Props> = ({
  label,
  selected = false,
  onPress,
  testID,
  size = "md",
  leading,
  accessibilityLabel,
  silent,
}) => {
  const { focusProps, ringStyle } = useFocusRing();
  return (
    <Pressable
      onPress={() => {
        if (!silent) haptic.selection();
        onPress();
      }}
      testID={testID}
      hitSlop={size === "sm" ? 4 : 0}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={accessibilityLabel || label}
      {...focusProps}
      style={({ pressed }) => [
        styles.chip,
        size === "sm" && styles.small,
        selected ? styles.selected : styles.unselected,
        pressed && !selected && styles.pressed,
        ringStyle,
      ]}
    >
      {selected ? (
        <Icon name="check" size={16} color={colors.brand} />
      ) : leading ? (
        <View style={styles.leading}>{leading}</View>
      ) : null}
      <Text
        maxFontSizeMultiplier={textScaleCap.control}
        style={[
          selected ? textStyles.chipSelected : textStyles.chip,
          { fontFamily: fontFor(label, selected ? "semibold" : "medium") },
          { color: selected ? colors.brand : colors.text },
        ]}
        numberOfLines={1}
      >
        {label}
      </Text>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  chip: {
    height: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  small: { height: 36, paddingHorizontal: 12 },
  leading: { alignItems: "center", justifyContent: "center" },
  unselected: { backgroundColor: colors.surface, borderColor: colors.border },
  selected: { backgroundColor: colors.brandTint, borderColor: colors.brand },
  pressed: { backgroundColor: colors.bg },
});
