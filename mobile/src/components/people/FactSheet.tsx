// The sheet behind a row in "The little things" (decision 21, proposed):
// add a fact, or change or remove a saved one. The kinds are the ones the
// card has always had: something they like, something to avoid, or a date.
import React, { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import type { MemoryFact } from "@/src/api/endpoints";
import { Button } from "@/src/components/Button";
import { Chip } from "@/src/components/Chip";
import { Input } from "@/src/components/Input";
import { Sheet } from "@/src/components/Sheet";

const KINDS: { kind: MemoryFact["kind"]; label: string }[] = [
  { kind: "like", label: "Like" },
  { kind: "avoid", label: "Avoid" },
  { kind: "date", label: "Date" },
];

type Props = {
  visible: boolean;
  onClose: () => void;
  /** The fact being edited. Null adds a new one. */
  fact: MemoryFact | null;
  busy: boolean;
  onSave: (fact: MemoryFact) => void;
  onRemove: () => void;
};

export const FactSheet: React.FC<Props> = ({ visible, onClose, fact, busy, onSave, onRemove }) => {
  const [text, setText] = useState("");
  const [kind, setKind] = useState<MemoryFact["kind"]>("like");

  // Each opening starts from the fact it was opened for.
  useEffect(() => {
    if (!visible) return;
    setText(fact?.text ?? "");
    setKind(fact?.kind ?? "like");
  }, [visible, fact]);

  const trimmed = text.trim();
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={fact ? "Edit a little thing" : "Add a little thing"}
      testID="fact-sheet"
    >
      <Input
        value={text}
        onChangeText={setText}
        placeholder="e.g. Loves filter coffee"
        accessibilityLabel={fact ? "Edit a little thing" : "Add a little thing"}
        maxLength={140}
        returnKeyType="done"
        inputTestID="fact-text-input"
      />
      <View style={styles.kinds}>
        {KINDS.map((k) => (
          <Chip
            key={k.kind}
            label={k.label}
            selected={kind === k.kind}
            onPress={() => setKind(k.kind)}
            testID={`fact-kind-${k.kind}`}
          />
        ))}
      </View>
      <Button
        label="Save"
        onPress={() => onSave({ text: trimmed, kind })}
        disabled={!trimmed}
        loading={busy}
        style={styles.save}
        testID="fact-add-button"
      />
      {fact ? (
        <Button
          label="Remove"
          variant="destructive"
          size="medium"
          iconLeft="trash"
          onPress={onRemove}
          disabled={busy}
          style={styles.remove}
          testID="fact-remove-button"
        />
      ) : null}
    </Sheet>
  );
};

const styles = StyleSheet.create({
  kinds: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 },
  save: { marginTop: 20 },
  remove: { marginTop: 10 },
});
