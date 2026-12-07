// Sign up or log in: one screen, two steps.
//
// Step 1 is the drawn auth screen: "Continue with Google" (when it is
// configured) and an email field with "Continue with email". Apple is hidden
// until it exists (decision 13).
// Step 2 is the password step, with the address filled in. From there a new
// user goes to sign up and a returning one logs in or resets a password.
//
// The email travels between steps and screens through authDraft (memory
// only), never through a route param.
import React, { useEffect, useRef, useState } from "react";
import { BackHandler, Linking, StyleSheet, Text, TextInput, View } from "react-native";
import { useRouter } from "expo-router";
import { GoogleSignIn } from "@/src/components/GoogleSignIn";
import { Input } from "@/src/components/Input";
import { LinkButton } from "@/src/components/LinkButton";
import { PrimaryButton } from "@/src/components/PrimaryButton";
import { Screen, useSidePadding } from "@/src/components/Screen";
import { TitleBar } from "@/src/components/TitleBar";
import { useAuth } from "@/src/context/AuthContext";
import { useToast } from "@/src/context/ToastContext";
import { extractErrorMessage } from "@/src/api/client";
import { authDraft } from "@/src/lib/auth-draft";
import { routeAfterAuth } from "@/src/navigation/route-after-auth";
import { EMAIL_ERROR, isFullEmail } from "@/src/utils/validation";
import { colors, fonts, textScaleCap, textStyles } from "@/src/theme";
import { PRIVACY_URL, TERMS_URL } from "@/src/constants/links";


type Step = "email" | "password";

export default function LoginScreen() {
  const router = useRouter();
  const { login } = useAuth();
  const toast = useToast();
  const side = useSidePadding("brand");
  const passwordRef = useRef<TextInput>(null);

  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState(authDraft.get());
  const [emailError, setEmailError] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  // Android back on the password step returns to the email step first.
  useEffect(() => {
    if (step !== "password") return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      setStep("email");
      return true;
    });
    return () => sub.remove();
  }, [step]);

  const goBack = () => {
    if (step === "password") {
      setStep("email");
      return;
    }
    if (router.canGoBack()) router.back();
    else router.replace("/welcome");
  };

  const continueWithEmail = () => {
    if (!isFullEmail(email)) {
      setEmailError(EMAIL_ERROR);
      return;
    }
    setEmailError(null);
    authDraft.set(email);
    setStep("password");
  };

  const onSubmit = async () => {
    if (!email.trim() || !password) {
      toast.error("Enter your email and password.");
      return;
    }
    try {
      setLoading(true);
      const user = await login(email.trim(), password);
      authDraft.clear();
      routeAfterAuth(user, router);
    } catch (err) {
      toast.error(extractErrorMessage(err, "Could not sign in. Try again."));
    } finally {
      setLoading(false);
    }
  };

  const openLink = (url: string) => Linking.openURL(url).catch(() => {});

  const onEmailChange = (value: string) => {
    setEmail(value);
    if (emailError) setEmailError(null);
  };

  return (
    <Screen padding="none" contentStyle={styles.content} testID="login-page">
      <TitleBar onBack={goBack} backTestID="login-back" />
      <View style={[styles.body, { paddingHorizontal: side }]}>
        {step === "email" ? (
          <>
            <Text maxFontSizeMultiplier={textScaleCap.heading} style={styles.h1} accessibilityRole="header">
              {"Let's get you in."}
            </Text>
            <Text style={styles.sub}>{"New or returning, it's the same step."}</Text>

            <View style={styles.providers}>
              <GoogleSignIn testID="login-google-button" />
            </View>

            <Input
              label="Email"
              placeholder="you@example.com"
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="email"
              textContentType="emailAddress"
              returnKeyType="next"
              value={email}
              onChangeText={onEmailChange}
              onSubmitEditing={continueWithEmail}
              error={emailError}
              inputTestID="login-email-input"
            />
            <PrimaryButton
              label="Continue with email"
              onPress={continueWithEmail}
              style={styles.cta}
              testID="login-continue-email"
            />
          </>
        ) : (
          <>
            <Text maxFontSizeMultiplier={textScaleCap.heading} style={styles.h1} accessibilityRole="header">
              Enter your password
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
                returnKeyType="next"
                value={email}
                onChangeText={onEmailChange}
                onSubmitEditing={() => passwordRef.current?.focus()}
                inputTestID="login-email-input"
              />
              <Input
                ref={passwordRef}
                label="Password"
                secureTextEntry
                autoFocus
                autoCapitalize="none"
                autoComplete="password"
                textContentType="password"
                returnKeyType="go"
                value={password}
                onChangeText={setPassword}
                onSubmitEditing={onSubmit}
                inputTestID="login-password-input"
              />
            </View>
            <PrimaryButton
              label="Log in"
              onPress={onSubmit}
              loading={loading}
              style={styles.cta}
              testID="login-submit-button"
            />
            <View style={styles.links}>
              <LinkButton
                label="Forgot password?"
                onPress={() => {
                  authDraft.set(email);
                  router.push("/forgot-password");
                }}
                testID="login-forgot-link"
              />
              <LinkButton
                label="New here? Create an account"
                onPress={() => {
                  authDraft.set(email);
                  router.push("/signup");
                }}
                testID="login-signup-link"
              />
            </View>
          </>
        )}

        <View style={styles.spacer} />

        <Text style={styles.legal} testID="login-legal">
          By continuing you agree to our{" "}
          <Text style={styles.legalLink} accessibilityRole="link" onPress={() => openLink(TERMS_URL)}>
            Terms
          </Text>{" "}
          and{" "}
          <Text style={styles.legalLink} accessibilityRole="link" onPress={() => openLink(PRIVACY_URL)}>
            Privacy Policy
          </Text>
          .
        </Text>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, gap: 0 },
  body: { flexGrow: 1 },
  h1: { ...textStyles.h1, color: colors.text, marginTop: 8 },
  sub: { ...textStyles.bodySmall, color: colors.textSecondary, marginTop: 8 },
  providers: { marginTop: 28 },
  fields: { marginTop: 28, gap: 16 },
  cta: { marginTop: 16 },
  links: { marginTop: 8, alignItems: "center" },
  spacer: { flexGrow: 1, minHeight: 24 },
  legal: {
    fontFamily: fonts.regular,
    fontSize: 13,
    lineHeight: 19.5,
    color: colors.textSecondary,
    textAlign: "center",
    paddingBottom: 8,
  },
  legalLink: { fontFamily: fonts.semibold, color: colors.brand },
});
