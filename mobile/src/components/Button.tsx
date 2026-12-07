// Button: every labelled button in the app (spec section 3).
// Radius 26, horizontal padding 22, 8 between icon and label, icon 18,
// weight 600. Press feedback is a colour change over about 120ms: no scale,
// no opacity dip.
//
// Heights: large 52 (full width calls to action, the composer row), medium 48
// (full width secondary actions in lists), small 46 (action rows on cards,
// profile actions, dialogs, empty states), compact 44 ("Add person", "Keep").
import React from "react";
import {
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from "react-native";
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { Icon, IconName } from "@/src/components/Icon";
import { LoadingDots } from "@/src/components/LoadingDots";
import { useFocusRing } from "@/src/components/focus";
import { haptic } from "@/src/lib/haptics";
import { colors, motion, radius, textScaleCap, textStyles } from "@/src/theme";

export type ButtonVariant =
  | "primary"
  | "secondary"
  | "tinted"
  | "text"
  | "destructive" // secondary with a negative label and icon
  | "destructiveFilled"; // the confirm button inside a dialog

export type ButtonSize = "large" | "medium" | "small" | "compact";

export type ButtonProps = {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** An icon name, or any element (kept for older call sites). */
  iconLeft?: IconName | React.ReactElement;
  iconRight?: IconName | React.ReactElement;
  loading?: boolean;
  /** Shown after the loading dots, for example "Writing". */
  loadingLabel?: string;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  accessibilityLabel?: string;
  accessibilityHint?: string;
};

const HEIGHT: Record<ButtonSize, number> = { large: 52, medium: 48, small: 46, compact: 44 };

const LABEL = {
  large: textStyles.button,
  medium: textStyles.button,
  small: textStyles.buttonSmall,
  compact: textStyles.buttonCompact,
} as const;

type Palette = {
  fill: string;
  fillPressed: string;
  label: string;
  border: string | null;
};

const PALETTE: Record<ButtonVariant, Palette> = {
  primary: {
    fill: colors.brand,
    fillPressed: colors.brandPressed,
    label: colors.onBrand,
    border: null,
  },
  secondary: {
    fill: colors.surface,
    fillPressed: colors.bg,
    label: colors.text,
    border: colors.border,
  },
  tinted: {
    fill: colors.brandTint,
    fillPressed: colors.skeletonOnTint,
    label: colors.brand,
    border: colors.brandTint,
  },
  text: {
    fill: "transparent",
    fillPressed: "transparent",
    label: colors.brand,
    border: null,
  },
  destructive: {
    fill: colors.surface,
    fillPressed: colors.bg,
    label: colors.negative,
    border: colors.border,
  },
  destructiveFilled: {
    fill: colors.negative,
    fillPressed: colors.negativeOnBg,
    label: colors.onBrand,
    border: null,
  },
};

const FILLED: ButtonVariant[] = ["primary", "destructiveFilled"];

export const Button: React.FC<ButtonProps> = ({
  label,
  onPress,
  variant = "primary",
  size = "large",
  iconLeft,
  iconRight,
  loading = false,
  loadingLabel,
  disabled = false,
  style,
  testID,
  accessibilityLabel,
  accessibilityHint,
}) => {
  const inactive = disabled || loading;
  const palette = PALETTE[variant];
  const filled = FILLED.includes(variant);
  const isText = variant === "text";
  const { focusProps, ringStyle } = useFocusRing();

  // A disabled filled button swaps to the disabled fill. A disabled outlined
  // or text button keeps its surface and only greys the label.
  const showDisabled = disabled && !loading;
  const labelColor = showDisabled ? colors.disabledText : palette.label;
  const staticFill = showDisabled && filled ? colors.disabledFill : null;

  // One animated style owns the fill in every state. Swapping between an
  // animated style and a plain one leaves the last animated colour on the
  // view, so a button that became disabled kept its brand fill.
  const press = useSharedValue(0);
  const { fill, fillPressed } = palette;
  const animatedFill = useAnimatedStyle(
    () => ({
      backgroundColor: staticFill ?? interpolateColor(press.value, [0, 1], [fill, fillPressed]),
    }),
    [staticFill, fill, fillPressed],
  );

  const renderIcon = (icon: IconName | React.ReactElement | undefined) => {
    if (!icon) return null;
    if (typeof icon === "string") return <Icon name={icon} size={18} color={labelColor} />;
    return icon;
  };

  return (
    <Pressable
      onPress={onPress}
      onPressIn={() => {
        if (inactive) return;
        press.value = withTiming(1, { duration: motion.press });
        if (variant === "primary") haptic.medium();
      }}
      onPressOut={() => {
        press.value = withTiming(0, { duration: motion.press });
      }}
      disabled={inactive}
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: inactive, busy: loading }}
      {...focusProps}
      style={[
        styles.base,
        { height: HEIGHT[size] },
        isText ? styles.textPadding : styles.padding,
        palette.border
          ? { borderWidth: 1, borderColor: showDisabled ? colors.border : palette.border }
          : null,
        ringStyle,
        style,
      ]}
    >
      {isText ? null : (
        <Animated.View
          pointerEvents="none"
          style={[styles.fill, animatedFill]}
        />
      )}
      {loading ? (
        <View style={styles.content}>
          <LoadingDots color={filled ? colors.onBrand : colors.brand} />
          {loadingLabel ? (
            <Text maxFontSizeMultiplier={textScaleCap.control} style={[LABEL[size], { color: labelColor }]} numberOfLines={1}>
              {loadingLabel}
            </Text>
          ) : null}
        </View>
      ) : (
        <View style={styles.content}>
          {renderIcon(iconLeft)}
          <Text maxFontSizeMultiplier={textScaleCap.control} style={[LABEL[size], styles.label, { color: labelColor }]} numberOfLines={1}>
            {label}
          </Text>
          {renderIcon(iconRight)}
        </View>
      )}
    </Pressable>
  );
};

const styles = StyleSheet.create({
  base: {
    borderRadius: radius.button,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  padding: { paddingHorizontal: 22 },
  textPadding: { paddingHorizontal: 8 },
  fill: { ...StyleSheet.absoluteFillObject },
  // maxWidth keeps the row inside the button, so a label that is too long
  // shrinks and ends in an ellipsis instead of spilling past both edges.
  content: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, maxWidth: "100%" },
  label: { flexShrink: 1 },
});
