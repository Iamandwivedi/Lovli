// Focus ring for keyboard and web: 2px cobalt, 2px offset (spec section 7).
// Touches never focus a control on a phone, so this only shows for a hardware
// keyboard, a switch control, or the web build.
import { useCallback, useState } from "react";
import type { ViewStyle } from "react-native";
import { colors } from "@/src/theme";

const RING: ViewStyle = {
  outlineColor: colors.brand,
  outlineStyle: "solid",
  outlineWidth: 2,
  outlineOffset: 2,
};

export const useFocusRing = () => {
  const [focused, setFocused] = useState(false);
  const onFocus = useCallback(() => setFocused(true), []);
  const onBlur = useCallback(() => setFocused(false), []);
  return { focusProps: { onFocus, onBlur }, ringStyle: focused ? RING : null };
};
