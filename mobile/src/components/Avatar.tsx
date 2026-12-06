// Avatar: a circle with the first letter of the name, weight 700, font size
// about 0.42 of the diameter. Sizes in use: 30, 32, 34, 40, 44, 48, 64.
// Two tint pairs, picked from a stable hash of the person's id so a person
// keeps the same colour everywhere. The signed in user's own avatar is always
// the cobalt pair (`self`).
import React from "react";
import { StyleProp, StyleSheet, Text, View, ViewStyle } from "react-native";
import { avatarInitial, avatarTone } from "@/src/utils/avatar-tone";
import { colors, fontFor } from "@/src/theme";

type Props = {
  name?: string | null;
  /** The person's id. Picks the tint pair. Falls back to the name. */
  id?: string | null;
  size?: number;
  /** The signed in user's own avatar: always cobalt. */
  self?: boolean;
  style?: StyleProp<ViewStyle>;
};

const PAIRS = {
  brand: { fill: colors.brandTint, text: colors.brand },
  positive: { fill: colors.positiveBg, text: colors.positive },
} as const;

export const Avatar: React.FC<Props> = ({ name, id, size = 40, self = false, style }) => {
  const pair = PAIRS[self ? "brand" : avatarTone(id || name)];
  const initial = avatarInitial(name);
  const fontSize = Math.round(size * 0.42);
  return (
    <View
      style={[
        styles.circle,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: pair.fill },
        style,
      ]}
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Text
        style={{
          fontFamily: fontFor(initial, "bold"),
          fontSize,
          lineHeight: Math.round(fontSize * 1.25),
          color: pair.text,
        }}
        allowFontScaling={false}
      >
        {initial}
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  circle: { alignItems: "center", justifyContent: "center" },
});
