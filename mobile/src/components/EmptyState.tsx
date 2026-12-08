// Empty state: a card with radius 20 and padding 24 20, centred. A 48 circle
// in brand tint with a 22 icon in cobalt, a title in 18 / 700 12 below, a
// body in 14.5 / 1.5 secondary text 4 below, and a primary button of height
// 46 16 below.
import React from "react";
import { StyleProp, StyleSheet, Text, View, ViewStyle } from "react-native";
import { Button } from "@/src/components/Button";
import { Card } from "@/src/components/Card";
import { Icon, IconName } from "@/src/components/Icon";
import { colors, fonts, textStyles } from "@/src/theme";

type Props = {
  icon: IconName;
  title: string;
  body: string;
  buttonLabel?: string;
  buttonIcon?: IconName;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

export const EmptyState: React.FC<Props> = ({
  icon,
  title,
  body,
  buttonLabel,
  buttonIcon,
  onPress,
  style,
  testID,
}) => (
  <Card large padded={false} style={[styles.card, style]} testID={testID}>
    <View style={styles.circle}>
      <Icon name={icon} size={22} color={colors.brand} />
    </View>
    <Text style={styles.title}>{title}</Text>
    <Text style={styles.body}>{body}</Text>
    {buttonLabel && onPress ? (
      <Button
        label={buttonLabel}
        iconLeft={buttonIcon}
        onPress={onPress}
        size="small"
        style={styles.button}
        testID={testID ? `${testID}-button` : undefined}
      />
    ) : null}
  </Card>
);

const styles = StyleSheet.create({
  card: { paddingVertical: 24, paddingHorizontal: 20, alignItems: "center" },
  circle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.brandTint,
    alignItems: "center",
    justifyContent: "center",
  },
  title: { ...textStyles.cardTitleLarge, color: colors.text, textAlign: "center", marginTop: 12 },
  body: {
    fontFamily: fonts.regular,
    fontSize: 14.5,
    lineHeight: 21.75,
    color: colors.textSecondary,
    textAlign: "center",
    marginTop: 4,
  },
  button: { marginTop: 16 },
});
