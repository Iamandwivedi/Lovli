// Add a person. The same form edits one, at memory/edit/[id].
import React from "react";
import { MemoryForm } from "@/src/screens/MemoryForm";

export default function AddMemory() {
  return <MemoryForm mode="create" />;
}
