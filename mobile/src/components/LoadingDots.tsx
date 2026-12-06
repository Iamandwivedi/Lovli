// Loading dots: three 6px circles, 4px apart. Each one fades 0.25 to 1 and
// lifts 2px over a 1.2s loop, staggered by 0, 0.15 and 0.3s. Under Reduce
// Motion they stop and render static.
import React, { useEffect } from "react";
import { StyleSheet, View, ViewStyle } from "react-native";
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { useReduceMotion } from "@/src/hooks/useReduceMotion";
import { colors, motion } from "@/src/theme";

type Props = {
  color?: string;
  /** Dot diameter. */
  size?: number;
  style?: ViewStyle;
};

const STAGGER_MS = [0, 150, 300] as const;

const Dot: React.FC<{ color: string; size: number; delay: number; still: boolean }> = ({
  color,
  size,
  delay,
  still,
}) => {
  const t = useSharedValue(0);

  useEffect(() => {
    if (still) {
      cancelAnimation(t);
      t.value = 1;
      return;
    }
    const ease = Easing.inOut(Easing.ease);
    // Design keyframes: rise by 40%, back by 80%, rest to 100%.
    t.value = 0;
    t.value = withDelay(
      delay,
      withRepeat(
        withSequence(
          withTiming(1, { duration: motion.dots * 0.4, easing: ease }),
          withTiming(0, { duration: motion.dots * 0.4, easing: ease }),
          withTiming(0, { duration: motion.dots * 0.2 }),
        ),
        -1,
        false,
      ),
    );
    return () => cancelAnimation(t);
  }, [delay, still, t]);

  const animated = useAnimatedStyle(() => ({
    opacity: 0.25 + t.value * 0.75,
    transform: [{ translateY: -2 * t.value }],
  }));

  return (
    <Animated.View
      style={[
        { width: size, height: size, borderRadius: size / 2, backgroundColor: color },
        still ? null : animated,
      ]}
    />
  );
};

export const LoadingDots: React.FC<Props> = ({ color = colors.brand, size = 6, style }) => {
  const still = useReduceMotion();
  return (
    <View
      style={[styles.row, style]}
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {STAGGER_MS.map((delay) => (
        <Dot key={delay} color={color} size={size} delay={delay} still={still} />
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 4 },
});
