// "Reply language" sheet: the three languages as radio rows (decision 14).
// It opens from the language button beside "Get replies". Choosing one closes
// the sheet. The screen saves the choice as the new default.
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type { Language } from "@/src/api/endpoints";
import { Sheet } from "@/src/components/Sheet";
import { useFocusRing } from "@/src/components/focus";
import { LANGUAGE_OPTIONS } from "@/src/constants/languages";
import { haptic } from "@/src/lib/haptics";
import { colors, fonts } from "@/src/theme";

type Props = {
  visible: boolean;
  onClose: () => void;
  value: Language;
  onChange: (next: Language) => void;
};

const Option: React.FC<{
  label: string;
  selected: boolean;
  last: boolean;
  onPress: () => void;
  testID: string;
}> = ({ label, selected, last, onPress, testID }) => {
  const { focusProps, ringStyle } = useFocusRing();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected, checked: selected }}
      accessibilityLabel={label}
      testID={testID}
      {...focusProps}
      style={({ pressed }) => [styles.row, !last && styles.divider, pressed && styles.pressed, ringStyle]}
    >
      <Text style={[styles.label, selected && styles.labelSelected]}>{label}</Text>
      <View style={[styles.radio, selected && styles.radioSelected]}>
        {selected ? <View style={styles.dot} /> : null}
      </View>
    </Pressable>
  );
};

export const LanguageSheet: React.FC<Props> = ({ visible, onClose, value, onChange }) => (
  <Sheet visible={visible} onClose={onClose} title="Reply language" testID="language-sheet">
    <View accessibilityRole="radiogroup">
      {LANGUAGE_OPTIONS.map((option, i) => (
        <Option
          key={option.value}
          label={option.label}
          selected={option.value === value}
          last={i === LANGUAGE_OPTIONS.length - 1}
          onPress={() => {
            haptic.selection();
            if (option.value !== value) onChange(option.value);
            onClose();
          }}
          testID={`language-${option.value}`}
        />
      ))}
    </View>
  </Sheet>
);

const styles = StyleSheet.create({
  row: { minHeight: 56, flexDirection: "row", alignItems: "center", gap: 12 },
  divider: { borderBottomWidth: 1, borderBottomColor: colors.border },
  pressed: { opacity: 0.7 },
  label: { flex: 1, fontFamily: fonts.medium, fontSize: 16, lineHeight: 22, color: colors.text },
  labelSelected: { fontFamily: fonts.bold, color: colors.brand },
  // An unselected radio uses the input edge, never the decorative border.
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: colors.inputEdge,
    alignItems: "center",
    justifyContent: "center",
  },
  radioSelected: { borderColor: colors.brand, borderWidth: 2 },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.brand },
});
