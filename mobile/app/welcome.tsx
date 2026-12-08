// Welcome: the first thing a signed out user sees. The wordmark, one sample
// exchange, the headline, and two ways in: "Get started" opens Create your
// account, and "Log in" opens the log in screen. The example chat itself
// lives on Reply home after sign in.
import React from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { ChatBubble } from "@/src/components/ChatBubble";
import { PrimaryButton } from "@/src/components/PrimaryButton";
import { Screen } from "@/src/components/Screen";
import { Wordmark } from "@/src/components/Wordmark";
import { useFocusRing } from "@/src/components/focus";
import { colors, fonts, textScaleCap, textStyles } from "@/src/theme";

export default function WelcomeScreen() {
  const router = useRouter();
  const { focusProps, ringStyle } = useFocusRing();
  const openSignup = () => router.push("/signup");
  const openLogin = () => router.push("/login");

  return (
    <Screen padding="brand" scroll={false} contentStyle={styles.screen} testID="welcome-screen">
      {/* Only this part scrolls, and only when it has to (a short phone, or a
          large text size). The two actions below stay in view. */}
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.mark}>
          <Wordmark size={38} />
        </View>

        <View style={styles.gap} />

        <View style={styles.chat}>
          <ChatBubble text="You've been acting different lately." />
          <ChatBubble variant="pick" text="Different in a good way or should I be worried? 😌" />
        </View>

        <View style={styles.gap} />

        <Text maxFontSizeMultiplier={textScaleCap.heading} style={styles.headline} accessibilityRole="header">
          Less overthinking.{"\n"}
          <Text maxFontSizeMultiplier={textScaleCap.heading} style={styles.headlineAccent}>More connecting.</Text>
        </Text>
        <Text style={styles.lead}>Your personal dating coach.</Text>
        <Text style={styles.sub}>Your wingman for every text, talk & situationship.</Text>
      </ScrollView>

      <PrimaryButton
        label="Get started"
        onPress={openSignup}
        style={styles.cta}
        testID="welcome-get-started"
      />
      <View style={styles.loginRow}>
        <Text style={styles.loginText}>Already have an account?</Text>
        <Pressable
          onPress={openLogin}
          accessibilityRole="button"
          accessibilityLabel="Log in"
          testID="welcome-login"
          {...focusProps}
          style={[styles.loginLink, ringStyle]}
        >
          {({ pressed }) => (
            <Text style={[styles.loginLinkText, pressed && { color: colors.brandPressed }]}>Log in</Text>
          )}
        </Pressable>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: { gap: 0 },
  scroll: { flex: 1 },
  // When there is room, the two gaps share the spare height.
  content: { flexGrow: 1 },
  mark: { paddingTop: 8, alignItems: "flex-start" },
  gap: { flexGrow: 1, minHeight: 28 },
  chat: { gap: 10 },
  headline: { ...textStyles.displayWelcome, color: colors.text },
  headlineAccent: { color: colors.brand },
  lead: { fontFamily: fonts.semibold, fontSize: 18, lineHeight: 25, color: colors.text, marginTop: 14 },
  sub: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 22.5, color: colors.textSecondary, marginTop: 4 },
  cta: { marginTop: 28 },
  loginRow: {
    marginTop: 6,
    minHeight: 44,
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
  },
  loginText: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 22, color: colors.textSecondary },
  loginLink: { minHeight: 44, paddingHorizontal: 4, justifyContent: "center", borderRadius: 8 },
  loginLinkText: { fontFamily: fonts.bold, fontSize: 15, lineHeight: 22, color: colors.brand },
});
