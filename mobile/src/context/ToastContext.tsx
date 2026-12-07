// In-app toast. Dark fill, white text 14 / 500, radius 16, padding 12 16,
// a leading icon 18, and the floating shadow. Fades in with an 8px slide.
// `toast.success` shows a check and `toast.error` an alert triangle. Pass an
// icon name to use a different one (for example the clipboard).
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { Animated, StyleSheet, Text, View } from "react-native";
import { useSegments } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon, IconName } from "@/src/components/Icon";
import { NAV_CLEARANCE, NAV_HEIGHT, navBottomOffset } from "@/src/components/navMetrics";
import { colors, fonts, layout, motion, radius, shadows } from "@/src/theme";

type ToastKind = "default" | "success" | "error";
type ToastState = { id: number; message: string; kind: ToastKind; icon: IconName | null };

type ToastContextValue = {
  show: (message: string, kind?: ToastKind, icon?: IconName) => void;
  success: (message: string, icon?: IconName) => void;
  error: (message: string, icon?: IconName) => void;
};

const DEFAULT_ICON: Record<ToastKind, IconName | null> = {
  default: null,
  success: "check",
  error: "alert-triangle",
};

const VISIBLE_MS = 2800;

const ToastContext = createContext<ToastContextValue | null>(null);

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const insets = useSafeAreaInsets();
  // Tab screens have the floating bottom navigation. Pushed screens do not,
  // so there the toast sits just above the bottom safe area.
  const onTabs = (useSegments() as string[])[0] === "(tabs)";
  const bottom = onTabs
    ? navBottomOffset(insets.bottom) + NAV_HEIGHT + NAV_CLEARANCE
    : Math.max(insets.bottom, 12) + 12;
  const [toast, setToast] = useState<ToastState | null>(null);
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(8)).current;
  const idRef = useRef(0);

  const show = useCallback((message: string, kind: ToastKind = "default", icon?: IconName) => {
    idRef.current += 1;
    setToast({ id: idRef.current, message, kind, icon: icon ?? DEFAULT_ICON[kind] });
  }, []);

  useEffect(() => {
    if (!toast) return;
    opacity.setValue(0);
    translateY.setValue(8);
    Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration: motion.fade, useNativeDriver: true }),
      Animated.timing(translateY, { toValue: 0, duration: motion.fade, useNativeDriver: true }),
    ]).start();
    const t = setTimeout(() => {
      Animated.parallel([
        Animated.timing(opacity, { toValue: 0, duration: motion.fade, useNativeDriver: true }),
        Animated.timing(translateY, { toValue: 8, duration: motion.fade, useNativeDriver: true }),
      ]).start(() => setToast((current) => (current?.id === toast.id ? null : current)));
    }, VISIBLE_MS);
    return () => clearTimeout(t);
  }, [toast, opacity, translateY]);

  const value = useMemo<ToastContextValue>(
    () => ({
      show,
      success: (m, icon) => show(m, "success", icon),
      error: (m, icon) => show(m, "error", icon),
    }),
    [show],
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      {toast ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.wrap,
            // 12 above the floating bottom navigation on tab screens.
            { bottom },
            { opacity, transform: [{ translateY }] },
          ]}
        >
          <View
            style={styles.toast}
            accessible
            accessibilityRole="alert"
            accessibilityLiveRegion="polite"
            accessibilityLabel={toast.message}
          >
            {toast.icon ? <Icon name={toast.icon} size={18} color={colors.onBrand} /> : null}
            <Text style={styles.text} testID="toast-message">
              {toast.message}
            </Text>
          </View>
        </Animated.View>
      ) : null}
    </ToastContext.Provider>
  );
};

export const useToast = () => {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used within ToastProvider");
  return ctx;
};

const styles = StyleSheet.create({
  wrap: {
    position: "absolute",
    left: 0,
    right: 0,
    alignItems: "center",
    paddingHorizontal: layout.screenPadding,
    zIndex: 9999,
  },
  toast: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: colors.toastBg,
    borderRadius: radius.input,
    paddingVertical: 12,
    paddingHorizontal: 16,
    maxWidth: 440,
    ...shadows.float,
  },
  text: {
    flexShrink: 1,
    fontFamily: fonts.medium,
    fontSize: 14,
    lineHeight: 19.5,
    color: colors.onBrand,
  },
});
