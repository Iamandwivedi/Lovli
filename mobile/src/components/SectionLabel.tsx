// Section label: 14 / 20, 700, secondary text, 8 below it. Sentence case,
// never uppercase. Sections sit 20 apart.
import React from "react";
import { StyleProp, StyleSheet, Text, TextStyle } from "react-native";
import { colors, textScaleCap, textStyles } from "@/src/theme";

type Props = {
  children: string;
  style?: StyleProp<TextStyle>;
  testID?: string;
};

export const SectionLabel: React.FC<Props> = ({ children, style, testID }) => (
  <Text
    maxFontSizeMultiplier={textScaleCap.heading}
    style={[styles.label, style]}
    accessibilityRole="header"
    testID={testID}
  >
    {children}
  </Text>
);

const styles = StyleSheet.create({
  label: { ...textStyles.sectionLabel, color: colors.textSecondary, marginBottom: 8 },
});
