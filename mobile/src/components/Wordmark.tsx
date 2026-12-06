// Wordmark: "Lovli" in Fraunces Semibold followed by a cobalt full stop.
// On a cobalt background the whole mark is one colour, ivory. Smallest size 22.
// The full stop is the brand motif: once per screen at most, never animated.
import React from "react";
import { StyleSheet, Text, View, ViewStyle } from "react-native";
import { brandText, colors } from "@/src/theme";

type Props = {
  /** Font size. 26 in the tab header, 38 on Welcome and Splash. */
  size?: number;
  /** Render the whole mark in ivory, for a cobalt background. */
  onCobalt?: boolean;
  style?: ViewStyle;
};

const MIN_SIZE = 22;

export const Wordmark: React.FC<Props> = ({ size = 26, onCobalt = false, style }) => {
  const fontSize = Math.max(MIN_SIZE, size);
  const main = onCobalt ? colors.bg : colors.text;
  const dot = onCobalt ? colors.bg : colors.brand;
  return (
    <View
      style={[styles.row, style]}
      testID="lovli-mark"
      accessible
      accessibilityRole="image"
      accessibilityLabel="Lovli"
    >
      <Text style={[brandText(fontSize), { color: main }]} maxFontSizeMultiplier={1.3}>
        Lovli
        <Text style={{ color: dot }}>.</Text>
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center" },
});
