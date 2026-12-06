// Bottom navigation: a solid bar, not floating. White, hairline border on
// top, padding 8 8 plus the bottom safe area. Four tabs, each flex 1, min
// height 52: a 56 by 30 pill holding a 22 icon, then the label.
// Active: cobalt icon and label (700), pill filled with brand tint.
// Inactive: secondary text (600), pill transparent.
//
// Driven by the swipe pager navigator (src/navigation/swipe-tabs.ts). The
// selection haptic fires on every tab change.
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type { MaterialTopTabBarProps } from "@react-navigation/material-top-tabs";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon, IconName } from "@/src/components/Icon";
import { useFocusRing } from "@/src/components/focus";
import { haptic } from "@/src/lib/haptics";
import { colors, layout, radius, textStyles } from "@/src/theme";

export const NAV_TABS: Record<string, { icon: IconName; label: string }> = {
  reply: { icon: "message-square", label: "Reply" },
  "ask-lovli": { icon: "message-dots", label: "Ask Lovli" },
  memory: { icon: "users", label: "People" },
  more: { icon: "grid", label: "More" },
};

type TabProps = {
  label: string;
  icon: IconName;
  focused: boolean;
  onPress: () => void;
  onLongPress: () => void;
  accessibilityLabel?: string;
  testID?: string;
};

const Tab: React.FC<TabProps> = ({
  label,
  icon,
  focused,
  onPress,
  onLongPress,
  accessibilityLabel,
  testID,
}) => {
  const { focusProps, ringStyle } = useFocusRing();
  const color = focused ? colors.brand : colors.textSecondary;
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      accessibilityRole="tab"
      accessibilityState={{ selected: focused }}
      accessibilityLabel={accessibilityLabel || label}
      testID={testID}
      android_ripple={{ color: "transparent" }}
      {...focusProps}
      style={[styles.tab, ringStyle]}
    >
      <View style={[styles.pill, focused && styles.pillActive]}>
        <Icon name={icon} size={22} color={color} />
      </View>
      <Text
        style={[focused ? textStyles.tabLabelActive : textStyles.tabLabel, { color }]}
        numberOfLines={1}
        maxFontSizeMultiplier={1.3}
      >
        {label}
      </Text>
    </Pressable>
  );
};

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

/** The bar itself, with no navigator attached. Also used by the dev gallery. */
export const BottomNavView: React.FC<{ items: BottomNavItem[]; bottomInset?: number }> = ({
  items,
  bottomInset = 0,
}) => (
  <View
    style={[styles.bar, { paddingBottom: 8 + bottomInset }]}
    accessibilityRole="tablist"
    testID="bottom-nav"
  >
    <View style={styles.inner}>
      {items.map((item) => (
        <Tab
          key={item.key}
          label={item.label}
          icon={item.icon}
          focused={item.focused}
          onPress={item.onPress}
          onLongPress={item.onLongPress || (() => {})}
          accessibilityLabel={item.accessibilityLabel}
          testID={item.testID}
        />
      ))}
    </View>
  </View>
);

export const BottomNav: React.FC<MaterialTopTabBarProps> = ({ state, descriptors, navigation }) => {
  const insets = useSafeAreaInsets();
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
  return <BottomNavView items={items} bottomInset={insets.bottom} />;
};

const styles = StyleSheet.create({
  bar: {
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: 8,
    paddingHorizontal: 8,
  },
  // Tablet and desktop: the tabs stay in the same centred column as content.
  inner: {
    flexDirection: "row",
    width: "100%",
    maxWidth: layout.maxContentWidth,
    alignSelf: "center",
  },
  tab: {
    flex: 1,
    minHeight: 52,
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
    borderRadius: radius.small,
  },
  pill: {
    width: 56,
    height: 30,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  pillActive: { backgroundColor: colors.brandTint },
});
