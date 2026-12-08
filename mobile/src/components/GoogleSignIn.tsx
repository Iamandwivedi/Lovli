// "Continue with Google" and the "or use email" divider under it, for Create
// your account and Log in. Renders nothing until GET /auth/google/config says Google
// is enabled and the bundle carries a client ID, so a misconfigured build
// simply shows the email form with no stray divider.
//
// The button shows its label only for now. Google's official logo file goes
// in when Aman adds it.
import React, { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { isAxiosError } from "axios";
import { SecondaryButton } from "@/src/components/SecondaryButton";
import { useAuth } from "@/src/context/AuthContext";
import { useToast } from "@/src/context/ToastContext";
import { authGoogleConfig } from "@/src/api/endpoints";
import { isGoogleConfigured, signInWithGoogle } from "@/src/auth/google";
import { routeAfterAuth } from "@/src/navigation/route-after-auth";
import { colors, fonts } from "@/src/theme";

type Props = {
  testID: string;
};

export const GoogleSignIn: React.FC<Props> = ({ testID }) => {
  const router = useRouter();
  const { loginWithGoogle } = useAuth();
  const toast = useToast();
  const [enabled, setEnabled] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!isGoogleConfigured()) return;
    let mounted = true;
    authGoogleConfig()
      .then((cfg) => {
        if (mounted) setEnabled(!!cfg?.enabled);
      })
      .catch(() => {
        if (mounted) setEnabled(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  if (!enabled) return null;

  const onPress = async () => {
    if (loading) return;
    try {
      setLoading(true);
      const idToken = await signInWithGoogle();
      if (!idToken) return; // user dismissed the sheet, say nothing
      const user = await loginWithGoogle(idToken);
      routeAfterAuth(user, router);
    } catch (err) {
      if (isAxiosError(err) && err.response?.status === 503) {
        toast.error("Google sign in is not available right now.");
      } else {
        toast.error("Could not sign you in with Google. Try again or use your email.");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <View>
      <SecondaryButton
        label="Continue with Google"
        onPress={onPress}
        loading={loading}
        size="large"
        testID={testID}
      />
      <View style={styles.divider}>
        <View style={styles.line} />
        <Text style={styles.dividerText}>or use email</Text>
        <View style={styles.line} />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  divider: { flexDirection: "row", alignItems: "center", gap: 12, marginVertical: 24 },
  line: { flex: 1, height: 1, backgroundColor: colors.border },
  dividerText: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18, color: colors.textSecondary },
});
