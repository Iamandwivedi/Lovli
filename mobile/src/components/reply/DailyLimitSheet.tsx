// Daily limit reached (spec 5.6). A sheet over the screen, with the input
// still in the composer. The numbers come from the usage object, never from
// a constant. The server resets the count when the phone's local date
// changes, so "at midnight" is true.
import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { Button } from "@/src/components/Button";
import { Icon } from "@/src/components/Icon";
import { Sheet } from "@/src/components/Sheet";
import { colors, fonts, textScaleCap, textStyles } from "@/src/theme";

type Props = {
  visible: boolean;
  /** Today's limit, from the usage object. */
  limit: number;
  onClose: () => void;
  onSeePremium: () => void;
};

export const DailyLimitSheet: React.FC<Props> = ({ visible, limit, onClose, onSeePremium }) => (
  <Sheet visible={visible} onClose={onClose} testID="limit-sheet">
    <View style={styles.badge}>
      <Icon name="clock" size={24} color={colors.caution} />
    </View>
    <Text maxFontSizeMultiplier={textScaleCap.heading} style={styles.title} accessibilityRole="header">
      {`That's today's ${limit} replies.`}
    </Text>
    <Text style={styles.body}>
      {`You get ${limit} more at midnight. Your message is still here, so you won't lose it.`}
    </Text>
    <Text style={styles.premium}>Premium gives you unlimited replies.</Text>
    <View style={styles.buttons}>
      <Button label="See Premium" onPress={onSeePremium} testID="limit-see-premium" />
      <Button label="Not now" variant="text" onPress={onClose} testID="limit-not-now" />
    </View>
  </Sheet>
);

const styles = StyleSheet.create({
  badge: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.cautionBg,
    alignItems: "center",
    justifyContent: "center",
  },
  title: { ...textStyles.h2Result, color: colors.text, marginTop: 14 },
  body: { fontFamily: fonts.regular, fontSize: 15.5, lineHeight: 23.25, color: colors.textSecondary, marginTop: 8 },
  premium: { fontFamily: fonts.semibold, fontSize: 15.5, lineHeight: 23.25, color: colors.text, marginTop: 8 },
  buttons: { marginTop: 20, gap: 4 },
});
