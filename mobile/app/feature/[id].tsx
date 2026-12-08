// The other five tools (spec 5.9): First message, Red flag check, Plan a
// date, Improve my text and Resolve a conflict. The id in the route is the
// tool's id, which for the four feature tools is also the backend's.
//
// Nothing else travels in the route: no chat text, no draft and no stored
// result. A tool that no longer exists goes back to the grid.
import React from "react";
import { Redirect, useLocalSearchParams } from "expo-router";
import { isToolId } from "@/src/constants/tools";
import { ToolScreen } from "@/src/screens/ToolScreen";

export default function FeatureScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  if (!isToolId(id) || id === "decode") return <Redirect href="/(tabs)/more" />;
  // A new key per tool, so one tool's input never shows up in another.
  return <ToolScreen key={id} toolId={id} />;
}
