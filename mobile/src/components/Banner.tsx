// Banner: an inline message. Radius 14, padding 12 14, gap 10: an icon 18,
// a title in 14 / 700, a body in 13.5 / 1.45 and optional inline link
// buttons. Every variant has an icon and a title, so state never rests on
// colour alone. Announced as an alert.
//
//   error:   negative tint, alert-triangle. Icon and title in `negativeOnBg`.
//   caution: caution tint, info icon.
//   success: positive tint, check.
//   info:    brand tint, info icon.
import React from "react";
import { StyleProp, StyleSheet, Text, View, ViewStyle } from "react-native";
import { Icon, IconName } from "@/src/components/Icon";
import { LinkButton } from "@/src/components/LinkButton";
import { colors, fonts, radius } from "@/src/theme";

export type BannerVariant = "error" | "caution" | "success" | "info";

export type BannerAction = { label: string; onPress: () => void; testID?: string };

type Props = {
  variant: BannerVariant;
  title: string;
  body?: string;
  actions?: BannerAction[];
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

const LOOK: Record<BannerVariant, { fill: string; ink: string; icon: IconName }> = {
  error: { fill: colors.negativeBg, ink: colors.negativeOnBg, icon: "alert-triangle" },
  caution: { fill: colors.cautionBg, ink: colors.caution, icon: "info" },
  success: { fill: colors.positiveBg, ink: colors.positive, icon: "check" },
  info: { fill: colors.brandTint, ink: colors.brand, icon: "info" },
};

export const Banner: React.FC<Props> = ({ variant, title, body, actions, style, testID }) => {
  const look = LOOK[variant];
  return (
    <View
      style={[styles.banner, { backgroundColor: look.fill }, style]}
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      testID={testID}
    >
      <View style={styles.icon}>
        <Icon name={look.icon} size={18} color={look.ink} />
      </View>
      <View style={styles.texts}>
        <Text style={[styles.title, { color: look.ink }]}>{title}</Text>
        {body ? <Text style={styles.body}>{body}</Text> : null}
        {actions && actions.length > 0 ? (
          <View style={styles.actions}>
            {actions.map((action) => (
              <LinkButton
                key={action.label}
                label={action.label}
                onPress={action.onPress}
                testID={action.testID}
              />
            ))}
          </View>
        ) : null}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  banner: {
    flexDirection: "row",
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: radius.inner,
  },
  icon: { paddingTop: 1 },
  texts: { flex: 1 },
  title: { fontFamily: fonts.bold, fontSize: 14, lineHeight: 19.5 },
  body: { fontFamily: fonts.regular, fontSize: 13.5, lineHeight: 19.5, color: colors.text, marginTop: 2 },
  // The links are 44 high for the tap target. Negative margins pull them back
  // so the banner does not grow by the full 44.
  actions: {
    flexDirection: "row",
    flexWrap: "wrap",
    marginTop: 6,
    marginBottom: -8,
    marginLeft: -6,
  },
});
