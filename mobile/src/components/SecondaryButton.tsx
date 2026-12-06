// Secondary button: white fill, hairline border, text label. A thin wrapper
// over Button that keeps the props older call sites use.
//
// Variants: "secondary", "tinted" (brand tint, for "Continue with Aanya"),
// "text" (no fill, for "Not now") and "destructive" (negative label and icon).
// "ghost" and "danger" are the old names for "text" and "destructive".
import React from "react";
import type { StyleProp, ViewStyle } from "react-native";
import { Button, ButtonSize, ButtonVariant } from "@/src/components/Button";
import type { IconName } from "@/src/components/Icon";

type Variant = "secondary" | "tinted" | "text" | "destructive" | "ghost" | "danger";

type Props = {
  label: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  iconLeft?: IconName | React.ReactElement;
  iconRight?: IconName | React.ReactElement;
  variant?: Variant;
  size?: ButtonSize;
  testID?: string;
  accessibilityLabel?: string;
};

const VARIANT: Record<Variant, ButtonVariant> = {
  secondary: "secondary",
  tinted: "tinted",
  text: "text",
  destructive: "destructive",
  ghost: "text",
  danger: "destructive",
};

export const SecondaryButton: React.FC<Props> = ({ variant = "secondary", size = "medium", ...rest }) => (
  <Button variant={VARIANT[variant]} size={size} {...rest} />
);
