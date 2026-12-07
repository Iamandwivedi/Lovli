// Title bar for pushed screens. Height 52, padding 0 10, gap 4.
// Back: a 44 plain icon button with chevron-left 20, labelled "Back".
// Title: 18 / 24, 700, flex 1. Right slot: a text link (15 / 600 cobalt,
// padding 12), a 44 icon button, or meta text (13 / 600 secondary).
//
// The bar does not add the top safe area. Put it inside a Screen, or pass
// `safeTop` when it sits at the very top of a plain View.
import React from "react";
import { Pressable, StyleProp, StyleSheet, Text, View, ViewStyle } from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { IconButton } from "@/src/components/IconButton";
import type { IconName } from "@/src/components/Icon";
import { useFocusRing } from "@/src/components/focus";
import { colors, fonts, textScaleCap, textStyles } from "@/src/theme";

type Props = {
  title?: string;
  /** Show the back button. Default true. */
  showBack?: boolean;
  /** Defaults to router.back(). */
  onBack?: () => void;
  backTestID?: string;
  /** Use an x (close) instead of the chevron, for modals. */
  backIcon?: "chevron-left" | "x";
  backLabel?: string;
  /** A text link on the right, for example "Skip", "Edit" or "Cancel". */
  rightLink?: { label: string; onPress: () => void; testID?: string };
  /** A 44 icon button on the right. */
  rightIcon?: { icon: IconName; accessibilityLabel: string; onPress: () => void; testID?: string };
  /** Meta text on the right, for example "9 left today". */
  rightMeta?: string;
  /** Add the top safe area inset above the bar. */
  safeTop?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

const RightLink: React.FC<{ label: string; onPress: () => void; testID?: string }> = ({
  label,
  onPress,
  testID,
}) => {
  const { focusProps, ringStyle } = useFocusRing();
  return (
    <Pressable
      onPress={onPress}
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      {...focusProps}
      style={[styles.rightLink, ringStyle]}
    >
      {({ pressed }) => (
        <Text
          maxFontSizeMultiplier={textScaleCap.control}
          style={[styles.rightLinkText, pressed && { color: colors.brandPressed }]}
        >
          {label}
        </Text>
      )}
    </Pressable>
  );
};

export const TitleBar: React.FC<Props> = ({
  title,
  showBack = true,
  onBack,
  backTestID,
  backIcon = "chevron-left",
  backLabel,
  rightLink,
  rightIcon,
  rightMeta,
  safeTop = false,
  style,
  testID,
}) => {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[styles.bar, safeTop && { marginTop: insets.top }, style]}
      testID={testID}
    >
      {showBack ? (
        <IconButton
          icon={backIcon}
          accessibilityLabel={backLabel || (backIcon === "x" ? "Close" : "Back")}
          onPress={onBack || (() => router.back())}
          testID={backTestID}
        />
      ) : null}
      {title ? (
        <Text maxFontSizeMultiplier={textScaleCap.heading}
          style={[styles.title, !showBack && styles.titleNoBack]}
          accessibilityRole="header"
          numberOfLines={2}
        >
          {title}
        </Text>
      ) : (
        <View style={styles.spacer} />
      )}
      {rightMeta ? (
        <Text maxFontSizeMultiplier={textScaleCap.control} style={styles.meta}>
          {rightMeta}
        </Text>
      ) : null}
      {rightLink ? <RightLink {...rightLink} /> : null}
      {rightIcon ? (
        <IconButton
          icon={rightIcon.icon}
          accessibilityLabel={rightIcon.accessibilityLabel}
          onPress={rightIcon.onPress}
          testID={rightIcon.testID}
        />
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  bar: {
    minHeight: 52,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
  },
  title: { ...textStyles.titleBar, color: colors.text, flex: 1 },
  // Without a back button the title starts on the 20 screen padding.
  titleNoBack: { paddingLeft: 10 },
  spacer: { flex: 1 },
  rightLink: { minHeight: 44, paddingHorizontal: 12, justifyContent: "center", borderRadius: 8 },
  rightLinkText: { fontFamily: fonts.semibold, fontSize: 15, lineHeight: 20, color: colors.brand },
  meta: {
    fontFamily: fonts.semibold,
    fontSize: 13,
    lineHeight: 18,
    color: colors.textSecondary,
    paddingHorizontal: 10,
  },
});
