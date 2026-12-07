// Splash: decides where to send the user. Solid ivory, the wordmark at 38
// centred, and the loading dots 24 below it. No tagline, no icon image.
//
// Holding state (9.1, decided after Phase 4 and Phase 5). When a session is
// stored but the launch check fails for any reason other than a 401, nobody
// is signed out. The splash stays up with the wordmark, a banner and "Try
// again". With no connection the banner says so, and the check runs again by
// itself when the connection returns. With a connection, the fault is ours
// and the banner says that instead.
import React, { useCallback, useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Banner } from "@/src/components/Banner";
import { LoadingDots } from "@/src/components/LoadingDots";
import { Wordmark } from "@/src/components/Wordmark";
import { useAuth } from "@/src/context/AuthContext";
import { useOnline } from "@/src/hooks/useOnline";
import { holdingBanner } from "@/src/utils/session-logic";
import { colors, layout } from "@/src/theme";

// A retry with no connection fails at once. The dots stay this long anyway,
// so a tap on "Try again" visibly does something.
const MIN_RETRY_MS = 700;

export default function Splash() {
  const { isChecking, isAuthed, isOnHold, retrySession, user } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const online = useOnline();
  const [retrying, setRetrying] = useState(false);

  useEffect(() => {
    if (isChecking || isOnHold) return;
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
  }, [isChecking, isOnHold, isAuthed, user, router]);

  const busy = useRef(false);
  const tryAgain = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    setRetrying(true);
    try {
      await Promise.all([retrySession(), new Promise((done) => setTimeout(done, MIN_RETRY_MS))]);
    } finally {
      busy.current = false;
      setRetrying(false);
    }
  }, [retrySession]);

  // The connection came back while holding: check again without being asked.
  const wasOnline = useRef(online);
  useEffect(() => {
    const returned = online && !wasOnline.current;
    wasOnline.current = online;
    if (returned && isOnHold) tryAgain();
  }, [online, isOnHold, tryAgain]);

  const holding = isOnHold && !retrying;
  const banner = holdingBanner(online);

  return (
    <View
      style={[styles.root, { paddingTop: insets.top, paddingBottom: insets.bottom }]}
      testID="splash-screen"
    >
      {/* Equal space above and below keeps the wordmark at the centre in both states. */}
      <View style={styles.space} />
      <Wordmark size={38} />
      <View style={styles.space}>
        {holding ? (
          <Banner
            variant={banner.variant}
            title={banner.title}
            body={banner.body}
            actions={[{ label: "Try again", onPress: tryAgain, testID: "splash-try-again" }]}
            style={styles.banner}
            testID={online ? "splash-error-banner" : "splash-offline-banner"}
          />
        ) : (
          <LoadingDots style={styles.dots} />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.bg,
    alignItems: "center",
    paddingHorizontal: layout.brandPadding,
  },
  space: { flex: 1, alignSelf: "stretch", alignItems: "center" },
  dots: { marginTop: 24 },
  banner: { marginTop: 24, alignSelf: "stretch", maxWidth: layout.maxContentWidth },
});
