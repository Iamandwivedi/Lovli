// Skeleton bar: 12 high, radius 6, pulsing opacity 0.55 to 1 over 1.4s.
// `skeleton` on white, `skeletonOnTint` on brandTint. Under Reduce Motion the
// pulse stops and the bar renders static.
import React, { useEffect } from "react";
import { DimensionValue, StyleProp, ViewStyle } from "react-native";
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { useReduceMotion } from "@/src/hooks/useReduceMotion";
import { colors, motion } from "@/src/theme";

type Tone = "default" | "tint" | "tintStrong";

const TONE_COLOR: Record<Tone, string> = {
  default: colors.skeleton,
  tint: colors.skeletonOnTint,
  tintStrong: colors.skeletonOnTintStrong,
};

type Props = {
  /** A number in points or a percentage string such as "72%". */
  width?: DimensionValue;
  height?: number;
  /** Corner radius. Defaults to half the height (6 for a bar). */
  radius?: number;
  tone?: Tone;
  style?: StyleProp<ViewStyle>;
};

export const Skeleton: React.FC<Props> = ({
  width = "100%",
  height = 12,
  radius,
  tone = "default",
  style,
}) => {
  const still = useReduceMotion();
  const t = useSharedValue(0);

  useEffect(() => {
    if (still) {
      cancelAnimation(t);
      t.value = 1;
      return;
    }
    t.value = 0;
    t.value = withRepeat(
      withTiming(1, { duration: motion.pulse / 2, easing: Easing.inOut(Easing.ease) }),
      -1,
      true,
    );
    return () => cancelAnimation(t);
  }, [still, t]);

  const animated = useAnimatedStyle(() => ({ opacity: 0.55 + t.value * 0.45 }));

  return (
    <Animated.View
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        {
          width,
          height,
          borderRadius: radius ?? height / 2,
          backgroundColor: TONE_COLOR[tone],
        },
        still ? null : animated,
        style,
      ]}
    />
  );
};
