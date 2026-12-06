// Tab screen header (Reply home only). Height 52: the wordmark at 26 on the
// left. On the right, 6 apart: the allowance chip (height 32, pill, white,
// hairline border, 13 / 600 secondary text) and the profile avatar (34 circle
// in brand tint inside a 44 hit area, opens Settings).
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { Avatar } from "@/src/components/Avatar";
import { Wordmark } from "@/src/components/Wordmark";
import { useFocusRing } from "@/src/components/focus";
import { useAuth } from "@/src/context/AuthContext";
import { colors, fonts, radius } from "@/src/theme";

type Props = {
  showSettings?: boolean;
  rightElement?: React.ReactNode;
  /** The allowance chip, for example "10 left today". `tone` is unused now. */
  credits?: { text: string; tone?: "default" | "pro" };
  /** Makes the allowance chip a button. It opens Premium. */
  onCreditsPress?: () => void;
};

export const AppHeader: React.FC<Props> = ({
  showSettings = true,
  rightElement,
  credits,
  onCreditsPress,
}) => {
  const router = useRouter();
  const { user } = useAuth();
  const chipFocus = useFocusRing();
  const avatarFocus = useFocusRing();
  return (
    <View style={styles.row} testID="app-header">
      {__DEV__ ? (
        // Development only: a long press opens the component gallery.
        <Pressable onLongPress={() => router.push("/dev/components")} accessible={false}>
          <Wordmark size={26} />
        </Pressable>
      ) : (
        <Wordmark size={26} />
      )}
      <View style={styles.right}>
        {credits ? (
          onCreditsPress ? (
            <Pressable
              onPress={onCreditsPress}
              accessibilityRole="button"
              accessibilityLabel={credits.text}
              hitSlop={6}
              testID="allowance-chip"
              {...chipFocus.focusProps}
              style={({ pressed }) => [styles.chip, pressed && styles.chipPressed, chipFocus.ringStyle]}
            >
              <Text style={styles.chipText} numberOfLines={1}>
                {credits.text}
              </Text>
            </Pressable>
          ) : (
            <View style={styles.chip} testID="allowance-chip">
              <Text style={styles.chipText} numberOfLines={1}>
                {credits.text}
              </Text>
            </View>
          )
        ) : null}
        {rightElement}
        {showSettings ? (
          <Pressable
            onPress={() => router.push("/settings")}
            testID="open-settings-button"
            accessibilityRole="button"
            accessibilityLabel="Profile and settings"
            {...avatarFocus.focusProps}
            style={({ pressed }) => [styles.avatarHit, pressed && styles.avatarPressed, avatarFocus.ringStyle]}
          >
            <Avatar name={user?.name || user?.email} size={34} self />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  row: {
    height: 52,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  right: { flexDirection: "row", alignItems: "center", gap: 6 },
  chip: {
    height: 32,
    paddingHorizontal: 12,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  chipPressed: { backgroundColor: colors.bg },
  chipText: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18, color: colors.textSecondary },
  // 44 hit area around the 34 avatar. The negative margin keeps the avatar's
  // edge on the screen padding.
  avatarHit: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    marginRight: -5,
  },
  avatarPressed: { opacity: 0.7 },
});
