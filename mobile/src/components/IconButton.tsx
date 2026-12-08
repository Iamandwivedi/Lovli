// Icon only buttons (spec section 3).
//   outlined: 46 circle, white fill, hairline border, icon 20. Regenerate.
//   plain:    44 circle, transparent, icon 19 to 20. Title bar actions in
//             `text`, row actions (copy, edit, delete) in `textSecondary`.
// Every icon only control needs an accessibility label.
import React from "react";
import { Pressable, StyleProp, StyleSheet, ViewStyle } from "react-native";
import { Icon, IconName } from "@/src/components/Icon";
import { useFocusRing } from "@/src/components/focus";
import { colors } from "@/src/theme";

type Props = {
  icon: IconName;
  accessibilityLabel: string;
  onPress: () => void;
  variant?: "outlined" | "plain";
  /** Icon colour. Defaults to `text`. */
  color?: string;
  iconSize?: number;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

export const IconButton: React.FC<Props> = ({
  icon,
  accessibilityLabel,
  onPress,
  variant = "plain",
  color = colors.text,
  iconSize = 20,
  disabled = false,
  style,
  testID,
}) => {
  const { focusProps, ringStyle } = useFocusRing();
  const outlined = variant === "outlined";
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      {...focusProps}
      style={({ pressed }) => [
        outlined ? styles.outlined : styles.plain,
        pressed && (outlined ? styles.outlinedPressed : styles.plainPressed),
        ringStyle,
        style,
      ]}
    >
      <Icon name={icon} size={iconSize} color={disabled ? colors.disabledText : color} />
    </Pressable>
  );
};

const styles = StyleSheet.create({
  outlined: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  outlinedPressed: { backgroundColor: colors.bg },
  plain: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  plainPressed: { backgroundColor: colors.disabledFill },
});
