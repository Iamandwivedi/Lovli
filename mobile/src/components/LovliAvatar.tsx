// Lovli's avatar: a cobalt circle with "L." in Fraunces Semibold, ivory.
// Font size is 0.56 of the diameter (32 gives 18, 36 gives 20, 48 gives 27).
// Used in Ask Lovli and on the Writing screen.
import React from "react";
import { StyleSheet, Text, View, ViewStyle } from "react-native";
import { brandText, colors } from "@/src/theme";

type Props = {
  size?: number;
  style?: ViewStyle;
};

export const LovliAvatar: React.FC<Props> = ({ size = 32, style }) => {
  const fontSize = Math.round(size * 0.56);
  return (
    <View
      style={[styles.circle, { width: size, height: size, borderRadius: size / 2 }, style]}
      accessible
      accessibilityRole="image"
      accessibilityLabel="Lovli"
    >
      <Text
        style={[brandText(fontSize, -0.02), styles.letter, { lineHeight: Math.round(fontSize * 1.2) }]}
        allowFontScaling={false}
      >
        L.
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  circle: {
    backgroundColor: colors.brand,
    alignItems: "center",
    justifyContent: "center",
  },
  letter: { color: colors.bg, textAlign: "center" },
});
