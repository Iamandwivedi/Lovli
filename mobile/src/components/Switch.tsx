// Switch: a 48 by 28 pill with a white 22 knob. On: cobalt track, knob right.
// Off: `inputEdge` track, knob left. The track is 28 high, so slop brings the
// tap target up to 44.
import React, { useEffect } from "react";
import { Pressable, StyleSheet } from "react-native";
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { useFocusRing } from "@/src/components/focus";
import { useReduceMotion } from "@/src/hooks/useReduceMotion";
import { haptic } from "@/src/lib/haptics";
import { colors, motion } from "@/src/theme";

type Props = {
  value: boolean;
  onValueChange: (next: boolean) => void;
  /** What the switch controls. Required: the track has no text of its own. */
  accessibilityLabel: string;
  disabled?: boolean;
  testID?: string;
};

const TRAVEL = 48 - 22 - 3 * 2;

export const Switch: React.FC<Props> = ({
  value,
  onValueChange,
  accessibilityLabel,
  disabled = false,
  testID,
}) => {
  const reduceMotion = useReduceMotion();
  const { focusProps, ringStyle } = useFocusRing();
  const t = useSharedValue(value ? 1 : 0);

  useEffect(() => {
    t.value = withTiming(value ? 1 : 0, { duration: reduceMotion ? 0 : motion.press });
  }, [reduceMotion, t, value]);

  const track = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(t.value, [0, 1], [colors.inputEdge, colors.brand]),
  }));
  const knob = useAnimatedStyle(() => ({ transform: [{ translateX: t.value * TRAVEL }] }));

  return (
    <Pressable
      onPress={() => {
        haptic.selection();
        onValueChange(!value);
      }}
      disabled={disabled}
      hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
      testID={testID}
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: value, disabled }}
      {...focusProps}
      style={[styles.hit, disabled && styles.disabled, ringStyle]}
    >
      <Animated.View style={[styles.track, track]}>
        <Animated.View style={[styles.knob, knob]} />
      </Animated.View>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  hit: { borderRadius: 14 },
  disabled: { opacity: 0.5 },
  track: { width: 48, height: 28, borderRadius: 14, padding: 3 },
  knob: { width: 22, height: 22, borderRadius: 11, backgroundColor: colors.surface },
});
