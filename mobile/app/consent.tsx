// Consent to send data to Anthropic (App Store guideline 5.1.2(i)): what is
// sent, who receives it and why, and an explicit yes before any of it goes.
//
// One screen, shown in two places:
//
// - On the way in ("entry"). Once after sign in, before Quick setup for a new
//   account, and at the next launch for an account with no answer stored.
//   Either button goes on into the app. "Not now" is an answer too, so the
//   screen does not come back at every launch.
// - Before a request ("ask"). With no yes on record, the first tap on "Get
//   replies", send in Ask Lovli or a tool's main button opens this same
//   screen. "Agree and continue" lets that request go ahead. "Not now" goes
//   back and nothing is sent.
//
// Agreeing is recorded on the account before anything proceeds. If it cannot
// be saved, the screen says so and stays.
import React, { useCallback, useEffect, useRef, useState } from "react";
import { BackHandler, Linking, StyleSheet, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Banner } from "@/src/components/Banner";
import { Button } from "@/src/components/Button";
import { LinkButton } from "@/src/components/LinkButton";
import { Screen } from "@/src/components/Screen";
import { Wordmark } from "@/src/components/Wordmark";
import { AI_CONSENT } from "@/src/constants/ai-consent";
import { PRIVACY_URL, TERMS_URL } from "@/src/constants/links";
import { useAuth } from "@/src/context/AuthContext";
import { useToast } from "@/src/context/ToastContext";
import { answerAiConsent } from "@/src/lib/ai-consent";
import { settleAiConsentAnswer } from "@/src/lib/ai-consent-state";
import { haptic } from "@/src/lib/haptics";
import { needsQuickSetup } from "@/src/navigation/route-after-auth";
import { colors, textScaleCap, textStyles } from "@/src/theme";

export default function ConsentScreen() {
  const router = useRouter();
  const toast = useToast();
  const { user } = useAuth();
  const params = useLocalSearchParams<{ mode?: string }>();
  const asking = params.mode === "ask";
  const [saving, setSaving] = useState<"agree" | "notNow" | null>(null);
  const [failed, setFailed] = useState(false);

  // In "ask" mode a request is waiting on this screen. However the screen
  // closes, it gets an answer, and anything but an explicit yes is a no.
  const settled = useRef(false);
  const settle = useCallback((agreed: boolean) => {
    if (settled.current) return;
    settled.current = true;
    settleAiConsentAnswer(agreed);
  }, []);
  useEffect(() => () => settle(false), [settle]);

  const goOn = useCallback(() => {
    router.replace(needsQuickSetup(user) ? "/onboarding" : "/(tabs)/reply");
  }, [router, user]);

  const agree = async () => {
    if (saving) return;
    setSaving("agree");
    setFailed(false);
    const outcome = await answerAiConsent(true);
    if (outcome === "failed") {
      setSaving(null);
      setFailed(true);
      return;
    }
    haptic.success();
    if (asking) {
      router.back();
      settle(true);
    } else {
      goOn();
    }
  };

  const notNow = useCallback(async () => {
    if (saving) return;
    setSaving("notNow");
    await answerAiConsent(false);
    if (asking) {
      settle(false);
      router.back();
      toast.show(AI_CONSENT.nothingSent);
    } else {
      goOn();
    }
  }, [asking, goOn, router, saving, settle, toast]);

  // On the way in there is nothing to go back to, so Android back is "Not now".
  useEffect(() => {
    if (asking) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      notNow();
      return true;
    });
    return () => sub.remove();
  }, [asking, notNow]);

  const open = (url: string) => Linking.openURL(url).catch(() => {});

  return (
    <Screen padding="brand" contentStyle={styles.screen} testID="consent-screen">
      <View style={styles.mark}>
        <Wordmark size={26} />
      </View>

      <Text
        maxFontSizeMultiplier={textScaleCap.heading}
        style={styles.title}
        accessibilityRole="header"
        testID="consent-title"
      >
        {AI_CONSENT.title}
      </Text>
      <Text style={styles.body} testID="consent-body">
        {AI_CONSENT.body}
      </Text>
      <Text style={styles.second} testID="consent-second">
        {AI_CONSENT.second}
      </Text>

      {/* A flexible gap pins the buttons low on a tall phone. */}
      <View style={styles.gap} />

      {failed ? (
        <Banner
          variant="error"
          title={AI_CONSENT.saveFailedTitle}
          body={AI_CONSENT.saveFailedBody}
          style={styles.banner}
          testID="consent-error"
        />
      ) : null}
      <Button
        label={AI_CONSENT.agree}
        onPress={agree}
        loading={saving === "agree"}
        disabled={saving === "notNow"}
        testID="consent-agree"
      />
      <Button
        label={AI_CONSENT.notNow}
        variant="text"
        onPress={notNow}
        disabled={saving !== null}
        style={styles.notNow}
        testID="consent-not-now"
      />
      <View style={styles.links}>
        <LinkButton label={AI_CONSENT.terms} onPress={() => open(TERMS_URL)} testID="consent-terms" />
        <LinkButton label={AI_CONSENT.privacy} onPress={() => open(PRIVACY_URL)} testID="consent-privacy" />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: { flexGrow: 1, paddingBottom: 12 },
  mark: { paddingTop: 12, paddingBottom: 28 },
  title: { ...textStyles.displaySmall, color: colors.text },
  body: { ...textStyles.body, color: colors.text, marginTop: 16 },
  second: { ...textStyles.body, fontFamily: textStyles.fieldLabel.fontFamily, color: colors.text, marginTop: 12 },
  gap: { flexGrow: 1, minHeight: 28 },
  banner: { marginBottom: 12 },
  notNow: { marginTop: 4 },
  links: { flexDirection: "row", justifyContent: "center", gap: 24, marginTop: 4 },
});
