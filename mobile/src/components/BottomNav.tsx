// Bottom navigation: a floating pill (spec 9.1, decided 2026-12-07).
// It sits 16 from the left and right edges, its bottom at the safe area plus
// 8 (never under 12), and at most 400 wide and centred on a wide screen.
// Height 64, radius 999, padding 6, white, hairline border and `shadows.nav`.
// Nothing behind it: no blur and no backdrop, content shows underneath.
//
// Four tabs, each flex 1: a 22 icon with the label under it. The active tab
// has a brand tint pill filling it, and that pill slides to the new tab in
// 250ms (it jumps under Reduce Motion). The bar hides while the keyboard is
// open. Driven by the swipe pager navigator (src/navigation/swipe-tabs.ts);
// the selection haptic fires on every tab change.
import React, { useEffect, useState } from "react";
import { LayoutChangeEvent, Pressable, StyleSheet, Text, View } from "react-native";
import type { MaterialTopTabBarProps } from "@react-navigation/material-top-tabs";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon, IconName } from "@/src/components/Icon";
import { useFocusRing } from "@/src/components/focus";
import { NAV_HEIGHT, NAV_MAX_WIDTH, NAV_SIDE, navBottomOffset } from "@/src/components/navMetrics";
import { useKeyboardVisible } from "@/src/hooks/useKeyboardVisible";
import { useReduceMotion } from "@/src/hooks/useReduceMotion";
import { haptic } from "@/src/lib/haptics";
import { colors, radius, shadows, textStyles } from "@/src/theme";

export const NAV_TABS: Record<string, { icon: IconName; label: string }> = {
  reply: { icon: "message-square", label: "Reply" },
  "ask-lovli": { icon: "message-dots", label: "Ask Lovli" },
  memory: { icon: "users", label: "People" },
  more: { icon: "grid", label: "More" },
};

const SLIDE_MS = 250;

export type BottomNavItem = {
  key: string;
  label: string;
  icon: IconName;
  focused: boolean;
  onPress: () => void;
  onLongPress?: () => void;
  accessibilityLabel?: string;
  testID?: string;
};

const Tab: React.FC<{ item: BottomNavItem }> = ({ item }) => {
  const { focusProps, ringStyle } = useFocusRing();
  const color = item.focused ? colors.brand : colors.textSecondary;
  return (
    <Pressable
      onPress={item.onPress}
      onLongPress={item.onLongPress}
      accessibilityRole="tab"
      accessibilityState={{ selected: item.focused }}
      accessibilityLabel={item.accessibilityLabel || item.label}
      testID={item.testID}
      android_ripple={{ color: "transparent" }}
      {...focusProps}
      style={[styles.tab, ringStyle]}
    >
      <Icon name={item.icon} size={22} color={color} />
      <Text
        style={[item.focused ? textStyles.tabLabelActive : textStyles.tabLabel, { color }]}
        numberOfLines={1}
        maxFontSizeMultiplier={1.3}
      >
        {item.label}
      </Text>
    </Pressable>
  );
};

/** The pill itself, with no navigator attached. Also used by the dev gallery. */
export const BottomNavPill: React.FC<{ items: BottomNavItem[] }> = ({ items }) => {
  const reduceMotion = useReduceMotion();
  const [rowWidth, setRowWidth] = useState(0);
  const activeIndex = Math.max(0, items.findIndex((i) => i.focused));
  const position = useSharedValue(activeIndex);

  useEffect(() => {
    position.value = reduceMotion
      ? activeIndex
      : withTiming(activeIndex, { duration: SLIDE_MS, easing: Easing.out(Easing.cubic) });
  }, [activeIndex, position, reduceMotion]);

  const tabWidth = items.length > 0 ? rowWidth / items.length : 0;
  const pillStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: position.value * tabWidth }],
  }));

  const onLayout = (e: LayoutChangeEvent) => {
    const next = e.nativeEvent.layout.width;
    setRowWidth((current) => (Math.abs(current - next) > 0.5 ? next : current));
  };

  return (
    <View style={styles.bar} accessibilityRole="tablist" testID="bottom-nav">
      <View style={styles.row} onLayout={onLayout}>
        {tabWidth > 0 ? (
          <Animated.View pointerEvents="none" style={[styles.activePill, { width: tabWidth }, pillStyle]} />
        ) : null}
        {items.map((item) => (
          <Tab key={item.key} item={item} />
        ))}
      </View>
    </View>
  );
};

export const BottomNav: React.FC<MaterialTopTabBarProps> = ({ state, descriptors, navigation }) => {
  const insets = useSafeAreaInsets();
  const keyboardVisible = useKeyboardVisible();
  if (keyboardVisible) return null;

  const items: BottomNavItem[] = state.routes.map((route, index) => {
    const focused = state.index === index;
    const options = descriptors[route.key]?.options ?? {};
    const meta = NAV_TABS[route.name] || NAV_TABS.more;
    return {
      key: route.key,
      label: typeof options.title === "string" ? options.title : meta.label,
      icon: meta.icon,
      focused,
      onPress: () => {
        const event = navigation.emit({
          type: "tabPress",
          target: route.key,
          canPreventDefault: true,
        });
        if (!focused && !event.defaultPrevented) {
          haptic.selection(); // selection haptic on every tab change
          navigation.navigate(route.name, route.params);
        }
      },
      onLongPress: () => navigation.emit({ type: "tabLongPress", target: route.key }),
      accessibilityLabel: options.tabBarAccessibilityLabel,
      testID: options.tabBarButtonTestID,
    };
  });

  return (
    // Absolutely placed, so it takes no room in the layout and content runs
    // underneath it. Tab screens add their own bottom padding (navMetrics).
    <View
      pointerEvents="box-none"
      style={[styles.floating, { bottom: navBottomOffset(insets.bottom) }]}
    >
      <BottomNavPill items={items} />
    </View>
  );
};

const styles = StyleSheet.create({
  floating: {
    position: "absolute",
    left: NAV_SIDE,
    right: NAV_SIDE,
    alignItems: "center",
  },
  bar: {
    width: "100%",
    maxWidth: NAV_MAX_WIDTH,
    height: NAV_HEIGHT,
    borderRadius: radius.pill,
    padding: 6,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.nav,
  },
  row: { flex: 1, flexDirection: "row" },
  activePill: {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: 0,
    borderRadius: radius.pill,
    backgroundColor: colors.brandTint,
  },
  tab: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
    borderRadius: radius.pill,
  },
});
