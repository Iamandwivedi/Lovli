// "By continuing you agree to our Terms and Privacy Policy." The one legal
// line under the sign up and log in screens, so both always say the same.
import React from "react";
import { Linking, StyleSheet, Text } from "react-native";
import { PRIVACY_URL, TERMS_URL } from "@/src/constants/links";
import { colors, fonts } from "@/src/theme";

const open = (url: string) => Linking.openURL(url).catch(() => {});

export const LegalLine: React.FC<{ testID?: string }> = ({ testID }) => (
  <Text style={styles.legal} testID={testID}>
    By continuing you agree to our{" "}
    <Text style={styles.link} accessibilityRole="link" onPress={() => open(TERMS_URL)}>
      Terms
    </Text>{" "}
    and{" "}
    <Text style={styles.link} accessibilityRole="link" onPress={() => open(PRIVACY_URL)}>
      Privacy Policy
    </Text>
    .
  </Text>
);

const styles = StyleSheet.create({
  legal: {
    fontFamily: fonts.regular,
    fontSize: 13,
    lineHeight: 19.5,
    color: colors.textSecondary,
    textAlign: "center",
    paddingBottom: 8,
  },
  link: { fontFamily: fonts.semibold, color: colors.brand },
});
