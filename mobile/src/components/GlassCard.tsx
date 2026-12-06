// TEMPORARY (legacy). The old V3 card, flattened to the new look: white fill,
// hairline border, no shadow. Screens that are not rebuilt yet still import
// it. New code uses Card. Phase 8 deletes this file.
import React from "react";
import { StyleSheet, View, ViewStyle } from "react-native";
import { colors, radius } from "@/src/theme";

type Props = {
  children: React.ReactNode;
  style?: ViewStyle;
  padded?: boolean;
  /** Kept so old call sites compile. All three look the same now. */
  variant?: "glass" | "solid" | "elevated";
  testID?: string;
};

export const GlassCard: React.FC<Props> = ({ children, style, padded = true, testID }) => (
  <View testID={testID} style={[styles.card, padded && styles.padded, style]}>
    {children}
  </View>
);

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.large,
  },
  padded: { padding: 16 },
});
