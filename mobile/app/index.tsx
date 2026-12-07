// Splash: decides where to send the user. Solid ivory, the wordmark at 38
// centred, and the loading dots 24 below it. No tagline, no icon image.
import React, { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import { LoadingDots } from "@/src/components/LoadingDots";
import { Wordmark } from "@/src/components/Wordmark";
import { useAuth } from "@/src/context/AuthContext";
import { colors } from "@/src/theme";

export default function Splash() {
  const { isChecking, isAuthed, user } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (isChecking) return;
    if (!isAuthed) {
      router.replace("/welcome");
      return;
    }
    // Authed: decide onboarding vs main.
    // Dev auto-login bypasses onboarding entirely so the tester lands on Reply.
    const devAutoLogin = process.env.EXPO_PUBLIC_DEV_AUTO_LOGIN === "true";
    const hasDefaults =
      !!user?.preferred_platform || !!user?.onboarding_complete;
    if (!hasDefaults && !devAutoLogin) {
      router.replace("/onboarding");
    } else {
      router.replace("/(tabs)/reply");
    }
  }, [isChecking, isAuthed, user, router]);

  return (
    <View style={styles.root} testID="splash-screen">
      <Wordmark size={38} />
      <LoadingDots style={styles.dots} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.bg,
    alignItems: "center",
    justifyContent: "center",
  },
  dots: { marginTop: 24 },
});
