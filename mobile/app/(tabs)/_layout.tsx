// Bottom tab layout, 4 tabs: Reply, Ask Lovli, People, More.
//
// Backed by a swipe pager (see src/navigation/swipe-tabs.ts) so the tabs move
// left and right like Instagram or WhatsApp. The bar is the floating BottomNav
// pill: it sits over the content, and tab screens pad their bottom to clear it.
//
// The People tab keeps its route name, `memory`, so deep links, analytics
// screen names and testIDs stay stable. Only what the user sees changed.
import React, { useEffect } from "react";
import { SwipeTabs } from "@/src/navigation/swipe-tabs";
import { BottomNav } from "@/src/components/BottomNav";
import { initNotifications, resyncNotificationsFromStorage } from "@/src/utils/notifications";
import { applyAppSwitcherProtection } from "@/src/lib/screen-privacy";
import { readLocalPrefs } from "@/src/lib/user-prefs";

export default function TabsLayout() {
  // Keep local reminder notifications in sync on (authed) app start.
  useEffect(() => {
    initNotifications();
    resyncNotificationsFromStorage();
    // App switcher blur / FLAG_SECURE, on by default.
    readLocalPrefs()
      .then((p) => applyAppSwitcherProtection(p.app_switcher_blur))
      .catch(() => {});
  }, []);

  return (
    <SwipeTabs
      tabBar={(props) => <BottomNav {...props} />}
      tabBarPosition="bottom"
      screenOptions={{
        // Render neighbours lazily: four screens that each fetch on focus
        // should not all mount at launch just because they are swipeable.
        lazy: true,
        swipeEnabled: true,
        animationEnabled: true,
      }}
    >
      <SwipeTabs.Screen
        name="reply"
        options={{
          title: "Reply",
          tabBarButtonTestID: "bottom-nav-reply",
          tabBarAccessibilityLabel: "Reply tab",
        }}
      />
      <SwipeTabs.Screen
        name="ask-lovli"
        options={{
          title: "Ask Lovli",
          tabBarButtonTestID: "bottom-nav-ask-lovli",
          tabBarAccessibilityLabel: "Ask Lovli tab",
        }}
      />
      <SwipeTabs.Screen
        name="memory"
        options={{
          title: "People",
          tabBarButtonTestID: "bottom-nav-memory",
          tabBarAccessibilityLabel: "People tab",
        }}
      />
      <SwipeTabs.Screen
        name="more"
        options={{
          title: "More",
          tabBarButtonTestID: "bottom-nav-more",
          tabBarAccessibilityLabel: "More tab",
        }}
      />
    </SwipeTabs>
  );
}
