// Badge: a small pill, 12.5 / 700.
//   positive ("Save 27%"): positive tint and text, height 24, padding 0 10.
//             `compact` is the 22 high, padding 0 8 size used in the plan card.
//   brand ("Example chat"): brand tint and cobalt, height 24.
//   neutral ("Free"): ivory fill, hairline border, secondary text, height 26.
import React from "react";
import { StyleProp, StyleSheet, Text, View, ViewStyle } from "react-native";
import { colors, radius, textScaleCap, textStyles } from "@/src/theme";

type Variant = "positive" | "brand" | "neutral";

type Props = {
  label: string;
  variant?: Variant;
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

export const Badge: React.FC<Props> = ({ label, variant = "brand", compact = false, style, testID }) => (
  <View
    style={[styles.badge, styles[variant], compact && styles.compact, style]}
    testID={testID}
  >
    <Text maxFontSizeMultiplier={textScaleCap.control} style={[textStyles.badge, { color: TEXT_COLOR[variant] }]} numberOfLines={1}>
      {label}
    </Text>
  </View>
);

const TEXT_COLOR: Record<Variant, string> = {
  positive: colors.positive,
  brand: colors.brand,
  neutral: colors.textSecondary,
};

const styles = StyleSheet.create({
  badge: {
    alignSelf: "flex-start",
    height: 24,
    paddingHorizontal: 10,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  compact: { height: 22, paddingHorizontal: 8 },
  positive: { backgroundColor: colors.positiveBg },
  brand: { backgroundColor: colors.brandTint },
  neutral: {
    height: 26,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
  },
});
