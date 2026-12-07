// Screen scaffold: solid ivory, safe area, scrollable content.
// Side padding is 20 (16 on a 320 wide phone, 24 on brand screens). On a
// tablet or desktop the content keeps to one centred 480 column on ivory.
// The bottom navigation floats over a tab screen, so `bottomTabSpacing` adds
// the bar height plus its offset plus 12 and the last content clears the bar.
// The bar hides while the keyboard is open, and so does that extra space.
import React from "react";
import {
  KeyboardAvoidingView,
  Platform,
  RefreshControl,
  ScrollView,
  ScrollViewProps,
  StyleSheet,
  View,
  ViewStyle,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { NAV_CLEARANCE, tabBarSpace } from "@/src/components/navMetrics";
import { useKeyboardVisible } from "@/src/hooks/useKeyboardVisible";
import { colors, layout } from "@/src/theme";

type Props = {
  children: React.ReactNode;
  scroll?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  contentStyle?: ViewStyle;
  scrollProps?: ScrollViewProps;
  keyboardAvoiding?: boolean;
  /** The screen sits above the bottom navigation (a tab screen). */
  bottomTabSpacing?: boolean;
  /** "brand" is the 24 side padding of Welcome, Auth, Onboarding and Premium. */
  padding?: "screen" | "brand" | "none";
  /** Skip the top safe area inset (a screen whose own header handles it). */
  noTopInset?: boolean;
  testID?: string;
};


/**
 * The side padding for the current window: 20 for a normal screen, 24 for a
 * brand screen, and 16 for either on a 320 wide phone. For screens that pass
 * `padding="none"` so a TitleBar can sit at its own 10, then pad the body.
 */
export const useSidePadding = (kind: "screen" | "brand" = "screen"): number => {
  const { width } = useWindowDimensions();
  if (width < layout.narrowWidth) return layout.screenPaddingNarrow;
  return kind === "brand" ? layout.brandPadding : layout.screenPadding;
};

export const Screen: React.FC<Props> = ({
  children,
  scroll = true,
  refreshing,
  onRefresh,
  contentStyle,
  scrollProps,
  keyboardAvoiding = true,
  bottomTabSpacing = false,
  padding = "screen",
  noTopInset = false,
  testID,
}) => {
  const insets = useSafeAreaInsets();
  const padded = useSidePadding(padding === "brand" ? "brand" : "screen");
  const side = padding === "none" ? 0 : padded;
  const keyboardVisible = useKeyboardVisible();
  const bottomPad = bottomTabSpacing
    ? keyboardVisible
      ? NAV_CLEARANCE
      : tabBarSpace(insets.bottom)
    : Math.max(insets.bottom, 16);
  const topPad = noTopInset ? 0 : insets.top;

  const inner = scroll ? (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={[
        styles.content,
        { paddingHorizontal: side, paddingBottom: bottomPad },
        contentStyle,
      ]}
      refreshControl={
        onRefresh ? (
          <RefreshControl
            refreshing={!!refreshing}
            onRefresh={onRefresh}
            tintColor={colors.brand}
            colors={[colors.brand]}
          />
        ) : undefined
      }
      showsVerticalScrollIndicator={false}
      {...scrollProps}
    >
      {children}
    </ScrollView>
  ) : (
    <View
      style={[
        styles.content,
        { paddingHorizontal: side, paddingBottom: bottomPad, flex: 1 },
        contentStyle,
      ]}
    >
      {children}
    </View>
  );

  return (
    // The top inset sits outside the scroll area, so content never slides
    // under the status bar.
    <View style={[styles.root, { paddingTop: topPad }]} testID={testID}>
      {keyboardAvoiding ? (
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          style={styles.flex}
        >
          {inner}
        </KeyboardAvoidingView>
      ) : (
        inner
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  flex: { flex: 1 },
  content: {
    gap: 16,
    width: "100%",
    maxWidth: layout.maxContentWidth,
    alignSelf: "center",
  },
});
