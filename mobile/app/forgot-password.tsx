// Forgot password: one screen, two steps. Step 1 asks for the email and
// requests a 6 digit code. Step 2 takes the code plus a new password and signs
// the user in through the same session path as every other sign in.
import React, { useCallback, useEffect, useState } from "react";
import { Platform, StyleSheet, Text, View } from "react-native";
import { isAxiosError } from "axios";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Input } from "@/src/components/Input";
import { LinkButton } from "@/src/components/LinkButton";
import { PrimaryButton } from "@/src/components/PrimaryButton";
import { Screen, useSidePadding } from "@/src/components/Screen";
import { TitleBar } from "@/src/components/TitleBar";
import { useAuth } from "@/src/context/AuthContext";
import { useToast } from "@/src/context/ToastContext";
import { extractErrorMessage } from "@/src/api/client";
import { requestPasswordReset } from "@/src/api/endpoints";
import { authDraft } from "@/src/lib/auth-draft";
import { routeAfterAuth } from "@/src/navigation/route-after-auth";
import { colors, fonts, textScaleCap, textStyles } from "@/src/theme";

const RESEND_SECONDS = 60;
const CODE_LENGTH = 6;
const MIN_PASSWORD = 6;

type Step = "email" | "code";

export default function ForgotPasswordScreen() {
  const router = useRouter();
  // The sign in screen hands the email over through authDraft. The param is
  // still read so an older link to this screen keeps working.
  const params = useLocalSearchParams<{ email?: string }>();
  const { completePasswordReset } = useAuth();
  const toast = useToast();
  const side = useSidePadding("brand");

  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState(params.email ?? authDraft.get());
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [sending, setSending] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  // Resend countdown. Ticks once a second while above zero.
  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/login");
  };

  const sendCode = useCallback(async () => {
    const cleaned = email.trim().toLowerCase();
    if (!cleaned) {
      toast.error("Tell me the email you signed up with.");
      return;
    }
    setSending(true);
    try {
      await requestPasswordReset(cleaned);
    } catch (err) {
      // The endpoint is designed to always answer 200, so any response at all
      // (even a 4xx or 5xx) is treated the same and the flow moves on. Only a
      // request that never reached the server keeps the user on this step.
      if (!isAxiosError(err) || !err.response) {
        toast.error("Check your connection and try again.");
        setSending(false);
        return;
      }
    }
    setSending(false);
    setEmail(cleaned);
    setStep("code");
    setCooldown(RESEND_SECONDS);
  }, [email, toast]);

  const submit = async () => {
    if (code.length !== CODE_LENGTH) {
      toast.error("Enter the 6 digit code from your email.");
      return;
    }
    if (password.length < MIN_PASSWORD) {
      toast.error("Your new password needs at least 6 characters.");
      return;
    }
    if (password !== confirm) {
      toast.error("Those passwords do not match.");
      return;
    }
    try {
      setSubmitting(true);
      const user = await completePasswordReset(email, code, password);
      authDraft.clear();
      toast.success("Done. You are signed in.");
      routeAfterAuth(user, router);
    } catch (err) {
      toast.error(extractErrorMessage(err, "That did not work. Try again."));
    } finally {
      setSubmitting(false);
    }
  };

  const changeEmail = () => {
    setCode("");
    setStep("email");
  };

  return (
    <Screen padding="none" contentStyle={styles.content} testID="forgot-password-page">
      <TitleBar onBack={goBack} backTestID="forgot-back" />
      <View style={[styles.body, { paddingHorizontal: side }]}>
        {step === "email" ? (
          <>
            <Text maxFontSizeMultiplier={textScaleCap.heading} style={styles.h1} accessibilityRole="header">
              Reset your password
            </Text>
            <Text style={styles.sub}>
              Tell me the email you signed up with and I will send you a 6 digit code.
            </Text>

            <View style={styles.fields}>
              <Input
                label="Email"
                placeholder="you@example.com"
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="email"
                textContentType="emailAddress"
                value={email}
                onChangeText={setEmail}
                onSubmitEditing={sendCode}
                returnKeyType="send"
                inputTestID="forgot-email-input"
              />
            </View>
            <PrimaryButton
              label="Send code"
              onPress={sendCode}
              loading={sending}
              style={styles.cta}
              testID="forgot-send-button"
            />

            <Text style={styles.note}>
              Signed up with Google? Go back and tap Continue with Google.
            </Text>
          </>
        ) : (
          <>
            <Text maxFontSizeMultiplier={textScaleCap.heading} style={styles.h1} accessibilityRole="header">
              Check your email
            </Text>
            <Text style={styles.sub}>
              If that email has a Lovli account, a code is on its way to {email}. It works for
              15 minutes.
            </Text>
            <View style={styles.resendRow}>
              {cooldown > 0 ? (
                <Text style={styles.resendWaiting} testID="forgot-resend-button">
                  Resend in {cooldown}s
                </Text>
              ) : (
                <LinkButton
                  label="Resend code"
                  onPress={sendCode}
                  disabled={sending}
                  style={styles.resendLink}
                  testID="forgot-resend-button"
                />
              )}
            </View>

            <View style={styles.fieldsAfterResend}>
              <Input
                label="Code"
                placeholder="000000"
                keyboardType="number-pad"
                textContentType="oneTimeCode"
                autoComplete={Platform.OS === "android" ? "sms-otp" : "one-time-code"}
                maxLength={CODE_LENGTH}
                value={code}
                onChangeText={(t) => setCode(t.replace(/[^0-9]/g, "").slice(0, CODE_LENGTH))}
                style={styles.codeInput}
                inputTestID="forgot-code-input"
              />
              <Input
                label="New password"
                secureTextEntry
                autoCapitalize="none"
                autoComplete="new-password"
                textContentType="newPassword"
                helper="At least 6 characters."
                value={password}
                onChangeText={setPassword}
                inputTestID="forgot-password-input"
              />
              <Input
                label="Confirm password"
                secureTextEntry
                autoCapitalize="none"
                autoComplete="new-password"
                textContentType="newPassword"
                value={confirm}
                onChangeText={setConfirm}
                onSubmitEditing={submit}
                returnKeyType="done"
                inputTestID="forgot-confirm-input"
              />
            </View>
            <PrimaryButton
              label="Set new password"
              onPress={submit}
              loading={submitting}
              style={styles.cta}
              testID="forgot-submit-button"
            />

            <View style={styles.links}>
              <LinkButton
                label="Use a different email"
                onPress={changeEmail}
                testID="forgot-change-email-link"
              />
            </View>
          </>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, gap: 0 },
  body: { flexGrow: 1, paddingBottom: 8 },
  h1: { ...textStyles.h1, color: colors.text, marginTop: 8 },
  sub: { ...textStyles.bodySmall, color: colors.textSecondary, marginTop: 8 },
  fields: { marginTop: 28, gap: 16 },
  fieldsAfterResend: { marginTop: 12, gap: 16 },
  cta: { marginTop: 16 },
  codeInput: {
    fontFamily: fonts.semibold,
    fontSize: 22,
    letterSpacing: 8,
    textAlign: "center",
  },
  note: {
    ...textStyles.secondarySmall,
    color: colors.textSecondary,
    marginTop: 20,
    textAlign: "center",
  },
  resendRow: { minHeight: 44, justifyContent: "center", alignItems: "flex-start", marginTop: 4 },
  resendWaiting: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 20, color: colors.textSecondary },
  // Pull the 6 point link padding back so the text lines up with the copy.
  resendLink: { marginLeft: -6 },
  links: { marginTop: 8, alignItems: "center" },
});
