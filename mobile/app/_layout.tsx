// Root layout: wraps the app in providers, loads the Lovli fonts, configures
// the Stack. Fonts load under the exact names in src/theme/typography.ts:
// Fraunces (the bundled 72pt display cut) for brand moments, Plus Jakarta Sans
// for everything else, Noto Sans Devanagari for Devanagari text.
import React, { useCallback, useEffect, useState } from "react";
import { View } from "react-native";
import { Stack, useSegments } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import * as Font from "expo-font";
import * as SplashScreen from "expo-splash-screen";
import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
} from "@expo-google-fonts/plus-jakarta-sans";
import {
  NotoSansDevanagari_400Regular,
  NotoSansDevanagari_600SemiBold,
} from "@expo-google-fonts/noto-sans-devanagari";
import { AskProvider } from "@/src/context/AskContext";
import { AuthProvider } from "@/src/context/AuthContext";
import { ReplyDraftProvider } from "@/src/context/ReplyDraftContext";
import { ToastProvider } from "@/src/context/ToastContext";
import { AppLockGate } from "@/src/components/AppLockGate";
import { initAnalytics, trackScreen } from "@/src/lib/analytics";
import { sweepImageCache } from "@/src/lib/image-cache";
import { colors, fonts } from "@/src/theme";

// Keep splash visible until fonts are ready so we never flash unstyled text.
SplashScreen.preventAutoHideAsync().catch(() => {});

// Screen views for analytics. Segments are the route TEMPLATE, for example
// ["memory", "[id]"], so a person's id never becomes part of a screen name.
function ScreenTracker() {
  const name = useSegments().join("/") || "index";
  useEffect(() => {
    trackScreen(name);
  }, [name]);
  return null;
}

export default function RootLayout() {
  const [fontsReady, setFontsReady] = useState(false);

  useEffect(() => {
    initAnalytics();
    // Every launch starts with no screenshot copies in the app cache: a
    // picked or compressed file left behind by a crash or a force quit is
    // deleted here ("Screenshots you upload: Not saved by Lovli").
    sweepImageCache();
  }, []);

  useEffect(() => {
    let mounted = true;
    Font.loadAsync({
      // The key is the family name from the theme, so no family string lives here.
      [fonts.brand]: require("../assets/fonts/Fraunces72pt-SemiBold.ttf"),
      PlusJakartaSans_400Regular,
      PlusJakartaSans_500Medium,
      PlusJakartaSans_600SemiBold,
      PlusJakartaSans_700Bold,
      NotoSansDevanagari_400Regular,
      NotoSansDevanagari_600SemiBold,
    })
      .catch(() => {})
      .finally(() => {
        if (mounted) setFontsReady(true);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const onLayout = useCallback(async () => {
    if (fontsReady) {
      await SplashScreen.hideAsync().catch(() => {});
    }
  }, [fontsReady]);

  if (!fontsReady) {
    return <View style={{ flex: 1, backgroundColor: colors.bg }} />;
  }

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.bg }} onLayout={onLayout}>
      <SafeAreaProvider>
        <AuthProvider>
          <ToastProvider>
            {/* Above the Stack, so the reply draft and its request outlive
                any one screen. */}
            <ReplyDraftProvider>
            <AskProvider>
            <AppLockGate>
              <StatusBar style="dark" />
              <ScreenTracker />
              {/* Pushed screens use the platform default push. Routes not
                  listed here are registered by expo-router with the defaults. */}
              <Stack
                screenOptions={{
                  headerShown: false,
                  contentStyle: { backgroundColor: colors.bg },
                }}
              >
                {/* Entry points that are replaced, never pushed: a fade reads
                    better than a push from nowhere. */}
                <Stack.Screen name="index" options={{ animation: "fade" }} />
                <Stack.Screen name="welcome" options={{ animation: "fade" }} />
                <Stack.Screen name="(tabs)" options={{ animation: "fade" }} />
                <Stack.Screen name="paywall" options={{ presentation: "modal" }} />
              </Stack>
            </AppLockGate>
            </AskProvider>
            </ReplyDraftProvider>
          </ToastProvider>
        </AuthProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
