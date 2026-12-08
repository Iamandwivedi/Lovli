// Decode the chat (spec 5.9). The shared tool screen does the work.
import React from "react";
import { ToolScreen } from "@/src/screens/ToolScreen";

export default function DecodeScreen() {
  return <ToolScreen toolId="decode" />;
}
