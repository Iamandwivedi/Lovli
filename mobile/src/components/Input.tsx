// Text field (spec section 3). Label 14 / 600 with 6 below it. Field: height
// 52, radius 16, white, 1px `inputEdge` (never the decorative border), text
// 16 / 24. Focused: 2px cobalt border. Error: 1.5px negative border and, 6
// below, an alert icon with the message in 13 / 600 negative. Multiline: min
// height 96.
import React, { forwardRef, useState } from "react";
import {
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
  ViewStyle,
} from "react-native";
import { Icon } from "@/src/components/Icon";
import { colors, fontFor, fonts, radius, textScaleCap, textStyles } from "@/src/theme";

type Props = TextInputProps & {
  label?: string;
  /** Adds "Optional" after the label, weight 500 in secondary text. */
  optional?: boolean;
  helper?: string;
  /** Shown under the field with an alert icon. Also turns the border negative. */
  error?: string | null;
  containerStyle?: ViewStyle;
  multiline?: boolean;
  inputTestID?: string;
};

export const Input = forwardRef<TextInput, Props>(function Input(
  {
    label,
    optional,
    helper,
    error,
    containerStyle,
    multiline,
    inputTestID,
    onFocus,
    onBlur,
    style,
    value,
    accessibilityLabel,
    ...rest
  },
  ref,
) {
  const [focused, setFocused] = useState(false);
  // The border grows from 1 to 1.5 or 2. Padding shrinks by the same amount so
  // the text does not move.
  const borderWidth = focused ? 2 : error ? 1.5 : 1;
  const inset = borderWidth - 1;

  return (
    <View style={containerStyle}>
      {label ? (
        <Text style={styles.label}>
          {label}
          {optional ? <Text style={styles.optional}> Optional</Text> : null}
        </Text>
      ) : null}
      <TextInput
        maxFontSizeMultiplier={textScaleCap.control}
        ref={ref}
        placeholderTextColor={colors.textSecondary}
        cursorColor={colors.brand}
        selectionColor={colors.brand}
        accessibilityLabel={accessibilityLabel || label}
        {...rest}
        value={value}
        multiline={multiline}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        testID={inputTestID}
        style={[
          styles.input,
          multiline ? styles.multiline : styles.singleLine,
          { fontFamily: fontFor(typeof value === "string" ? value : null) },
          {
            borderWidth,
            borderColor: focused ? colors.brand : error ? colors.negative : colors.inputEdge,
            paddingHorizontal: 16 - inset,
          },
          multiline && { paddingVertical: 14 - inset },
          style,
        ]}
      />
      {error ? (
        <View style={styles.errorRow} accessibilityRole="alert">
          <Icon name="alert-triangle" size={15} color={colors.negative} />
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : helper ? (
        <Text style={styles.helper}>{helper}</Text>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  label: { ...textStyles.fieldLabel, color: colors.text, marginBottom: 6 },
  optional: { fontFamily: fonts.medium, color: colors.textSecondary },
  input: {
    backgroundColor: colors.surface,
    borderRadius: radius.input,
    fontSize: 16,
    color: colors.text,
  },
  // No lineHeight on a single line field: iOS draws the caret and the text
  // off centre when one is set.
  singleLine: { height: 52, paddingVertical: 0 },
  multiline: { minHeight: 96, lineHeight: 24, textAlignVertical: "top" },
  errorRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 6 },
  errorText: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18, color: colors.negative, flex: 1 },
  helper: { ...textStyles.secondarySmall, color: colors.textSecondary, marginTop: 6 },
});
