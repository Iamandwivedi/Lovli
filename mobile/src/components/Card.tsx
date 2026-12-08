// Card: white, hairline border, radius 18, padding 16. People cards and empty
// states use radius 20 (`large`). Cards never have a shadow.
import React from "react";
import { StyleProp, StyleSheet, View, ViewStyle } from "react-native";
import { colors, radius } from "@/src/theme";

type Props = {
  children: React.ReactNode;
  /** Radius 20 instead of 18. */
  large?: boolean;
  /** Brand tint fill with no border, for Lovli's pick and "Lovli noticed". */
  tinted?: boolean;
  /** Set false to control padding from `style`. */
  padded?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

export const Card: React.FC<Props> = ({
  children,
  large = false,
  tinted = false,
  padded = true,
  style,
  testID,
}) => (
  <View
    style={[
      styles.card,
      large && styles.large,
      tinted && styles.tinted,
      padded && styles.padded,
      style,
    ]}
    testID={testID}
  >
    {children}
  </View>
);

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.card,
  },
  large: { borderRadius: radius.large },
  tinted: { backgroundColor: colors.brandTint, borderColor: colors.brandTint },
  padded: { padding: 16 },
});
