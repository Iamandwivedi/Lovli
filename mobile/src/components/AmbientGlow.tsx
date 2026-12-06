// TEMPORARY (legacy). The old lavender glow. The new design has no glow, so
// this keeps its place in the layout and draws nothing. Screens that are not
// rebuilt yet still import it. Phase 8 deletes this file.
import React from "react";
import { View, ViewStyle } from "react-native";

type Props = {
  size?: number;
  style?: ViewStyle;
};

export function AmbientGlow({ size = 400, style }: Props) {
  return <View pointerEvents="none" style={[{ width: size, height: size }, style]} />;
}
