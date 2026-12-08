// Bottom sheet: the one shared sheet for the person picker, the limit sheet,
// the language picker, the settings pickers and the delete confirmations.
// Scrim behind, no shadow. Sheet: white, top corners 26, padding 10 20 30
// plus the bottom safe area. Grabber 36 by 4 with 16 below it. Title 22 / 28.
//
// The scrim fades and the sheet slides up over about 300ms, ease out. Under
// Reduce Motion the sheet only fades. A tap on the scrim or the system back
// gesture closes it.
import React, { useEffect, useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleProp,
  StyleSheet,
  Text,
  View,
  ViewStyle,
  useWindowDimensions,
} from "react-native";
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useReduceMotion } from "@/src/hooks/useReduceMotion";
import { colors, layout, motion, radius, textScaleCap, textStyles } from "@/src/theme";

type Props = {
  visible: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
  /** Scroll the content when it is taller than the space available. */
  scroll?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
  testID?: string;
};

export const Sheet: React.FC<Props> = ({
  visible,
  onClose,
  title,
  children,
  scroll = false,
  contentStyle,
  testID,
}) => {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const reduceMotion = useReduceMotion();
  // The Modal stays mounted until the closing animation has finished.
  const [mounted, setMounted] = useState(visible);
  const progress = useSharedValue(0);

  useEffect(() => {
    if (visible) {
      setMounted(true);
      progress.value = withTiming(1, {
        duration: motion.sheet,
        easing: Easing.out(Easing.cubic),
      });
    } else {
      progress.value = withTiming(
        0,
        { duration: reduceMotion ? motion.fade : 220, easing: Easing.in(Easing.cubic) },
        (finished) => {
          if (finished) runOnJS(setMounted)(false);
        },
      );
    }
  }, [progress, reduceMotion, visible]);

  const scrimStyle = useAnimatedStyle(() => ({ opacity: progress.value }));
  const sheetStyle = useAnimatedStyle(() =>
    reduceMotion
      ? { opacity: progress.value }
      : { transform: [{ translateY: (1 - progress.value) * height }] },
  );

  if (!mounted) return null;

  const maxBodyHeight = height - insets.top - 140;
  const body = scroll ? (
    <ScrollView
      style={{ maxHeight: maxBodyHeight }}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
    >
      {children}
    </ScrollView>
  ) : (
    children
  );

  return (
    <Modal
      visible
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={styles.root}
      >
        <Animated.View style={[StyleSheet.absoluteFill, styles.scrim, scrimStyle]}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Close"
          />
        </Animated.View>
        <Animated.View
          style={[styles.sheet, { paddingBottom: 30 + insets.bottom }, sheetStyle]}
          accessibilityViewIsModal
          testID={testID}
        >
          <View style={styles.column}>
            <View style={styles.grabber} />
            {title ? (
              <Text maxFontSizeMultiplier={textScaleCap.heading} style={styles.title} accessibilityRole="header">
                {title}
              </Text>
            ) : null}
            <View style={contentStyle}>{body}</View>
          </View>
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: "flex-end" },
  scrim: { backgroundColor: colors.scrim },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.button,
    borderTopRightRadius: radius.button,
    paddingTop: 10,
    paddingHorizontal: layout.screenPadding,
  },
  // Tablet and desktop: content keeps to the same centred column.
  column: { width: "100%", maxWidth: layout.maxContentWidth, alignSelf: "center" },
  grabber: {
    alignSelf: "center",
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.border,
    marginBottom: 16,
  },
  title: { ...textStyles.h2, color: colors.text, marginBottom: 12 },
});
