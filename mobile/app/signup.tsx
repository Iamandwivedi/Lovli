// Sign up. Reached from the password step of the sign in screen, with the
// email already typed there filled in. All logic is unchanged.
import React, { useRef, useState } from "react";
import { StyleSheet, Text, TextInput, View } from "react-native";
import { useRouter } from "expo-router";
import { Input } from "@/src/components/Input";
import { PrimaryButton } from "@/src/components/PrimaryButton";
import { Screen, useSidePadding } from "@/src/components/Screen";
import { TitleBar } from "@/src/components/TitleBar";
import { useAuth } from "@/src/context/AuthContext";
import { useToast } from "@/src/context/ToastContext";
import { extractErrorMessage } from "@/src/api/client";
import { authDraft } from "@/src/lib/auth-draft";
import { routeAfterAuth } from "@/src/navigation/route-after-auth";
import { colors, textScaleCap, textStyles } from "@/src/theme";

export default function SignupScreen() {
  const router = useRouter();
  const { signup } = useAuth();
  const toast = useToast();
  const side = useSidePadding("brand");
  const emailRef = useRef<TextInput>(null);
  const passwordRef = useRef<TextInput>(null);

  const [name, setName] = useState("");
  const [email, setEmail] = useState(authDraft.get());
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/login");
  };

  const onSubmit = async () => {
    if (!name.trim()) {
      toast.error("Tell us your name.");
      return;
    }
    if (!email.trim() || !password) {
      toast.error("Add your email and a password.");
      return;
    }
    if (password.length < 6) {
      toast.error("Use at least 6 characters in your password.");
      return;
    }
    try {
      setLoading(true);
      const user = await signup(name.trim(), email.trim(), password);
      authDraft.clear();
      // A new account: the consent screen first, then Quick setup.
      routeAfterAuth(user, router);
    } catch (err) {
      toast.error(extractErrorMessage(err, "Could not create your account."));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Screen padding="none" contentStyle={styles.content} testID="signup-page">
      <TitleBar onBack={goBack} backTestID="signup-back" />
      <View style={[styles.body, { paddingHorizontal: side }]}>
        <Text maxFontSizeMultiplier={textScaleCap.heading} style={styles.h1} accessibilityRole="header">
          Create your account
        </Text>

        <View style={styles.fields}>
          <Input
            label="Name"
            placeholder="Your name"
            autoCapitalize="words"
            autoComplete="name"
            textContentType="name"
            returnKeyType="next"
            value={name}
            onChangeText={setName}
            onSubmitEditing={() => emailRef.current?.focus()}
            inputTestID="signup-name-input"
          />
          <Input
            ref={emailRef}
            label="Email"
            placeholder="you@example.com"
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            textContentType="emailAddress"
            returnKeyType="next"
            value={email}
            onChangeText={setEmail}
            onSubmitEditing={() => passwordRef.current?.focus()}
            inputTestID="signup-email-input"
          />
          <Input
            ref={passwordRef}
            label="Password"
            placeholder="At least 6 characters"
            secureTextEntry
            autoCapitalize="none"
            autoComplete="new-password"
            textContentType="newPassword"
            returnKeyType="go"
            value={password}
            onChangeText={setPassword}
            onSubmitEditing={onSubmit}
            inputTestID="signup-password-input"
          />
        </View>
        <PrimaryButton
          label="Create account"
          onPress={onSubmit}
          loading={loading}
          style={styles.cta}
          testID="signup-submit-button"
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, gap: 0 },
  body: { flexGrow: 1, paddingBottom: 8 },
  h1: { ...textStyles.h1, color: colors.text, marginTop: 8 },
  fields: { marginTop: 28, gap: 16 },
  cta: { marginTop: 16 },
});
