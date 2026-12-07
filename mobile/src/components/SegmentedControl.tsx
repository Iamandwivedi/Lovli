// Segmented control (onboarding language). Container: white, hairline border,
// radius 16, padding 4, gap 4. Segment: height 44, radius 12, 15 / 500.
// Selected: 1.5px cobalt border, brand tint fill, cobalt label at 700.
import React from "react";
import { Pressable, StyleProp, StyleSheet, Text, View, ViewStyle } from "react-native";
import { useFocusRing } from "@/src/components/focus";
import { haptic } from "@/src/lib/haptics";
import { colors, fontFor, radius, textScaleCap } from "@/src/theme";

export type SegmentOption<T extends string> = { value: T; label: string };

type Props<T extends string> = {
  options: readonly SegmentOption<T>[];
  value: T | null;
  onChange: (value: T) => void;
  /** Read out for the whole group, for example "Language". */
  accessibilityLabel: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

function Segment<T extends string>({
  option,
  selected,
  onPress,
  testID,
}: {
  option: SegmentOption<T>;
  selected: boolean;
  onPress: () => void;
  testID?: string;
}) {
  const { focusProps, ringStyle } = useFocusRing();
  return (
    <Pressable
      onPress={onPress}
      testID={testID}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={option.label}
      {...focusProps}
      style={({ pressed }) => [
        styles.segment,
        selected && styles.segmentSelected,
        pressed && !selected && styles.segmentPressed,
        ringStyle,
      ]}
    >
      <Text
        maxFontSizeMultiplier={textScaleCap.control}
        style={[
          styles.label,
          { fontFamily: fontFor(option.label, selected ? "bold" : "medium") },
          selected && { color: colors.brand },
        ]}
        numberOfLines={1}
      >
        {option.label}
      </Text>
    </Pressable>
  );
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  accessibilityLabel,
  style,
  testID,
}: Props<T>) {
  return (
    <View
      style={[styles.container, style]}
      accessibilityRole="radiogroup"
      accessibilityLabel={accessibilityLabel}
      testID={testID}
    >
      {options.map((option) => (
        <Segment
          key={option.value}
          option={option}
          selected={option.value === value}
          testID={testID ? `${testID}-${option.value}` : undefined}
          onPress={() => {
            if (option.value !== value) haptic.selection();
            onChange(option.value);
          }}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.input,
    padding: 4,
    gap: 4,
  },
  segment: {
    flex: 1,
    height: 44,
    borderRadius: radius.small,
    borderWidth: 1.5,
    borderColor: "transparent",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 6,
  },
  segmentSelected: { borderColor: colors.brand, backgroundColor: colors.brandTint },
  segmentPressed: { backgroundColor: colors.bg },
  label: { fontSize: 15, lineHeight: 20, color: colors.text },
});
