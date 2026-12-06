// Primary button: cobalt fill, white label. A thin wrapper over Button that
// keeps the props older call sites use (label, onPress, loading, disabled,
// style, testID).
import React from "react";
import type { StyleProp, ViewStyle } from "react-native";
import { Button, ButtonSize } from "@/src/components/Button";
import type { IconName } from "@/src/components/Icon";

type Props = {
  label: string;
  onPress: () => void;
  loading?: boolean;
  /** Shown after the loading dots, for example "Writing". */
  loadingLabel?: string;
  disabled?: boolean;
  size?: ButtonSize;
  iconLeft?: IconName;
  iconRight?: IconName;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  accessibilityLabel?: string;
};

export const PrimaryButton: React.FC<Props> = (props) => <Button variant="primary" {...props} />;
