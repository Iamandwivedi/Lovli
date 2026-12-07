// Grouped list: a card with padding 0 16 holding rows. Each row: min height
// 56, padding 10 0, gap 12, and a hairline divider under every row except the
// last. Row title 15.5 / 500. Optional second line, value, chevron, leading
// icon, or a control such as a Switch on the right.
import React from "react";
import { Pressable, StyleProp, StyleSheet, Text, View, ViewStyle } from "react-native";
import { Icon, IconName } from "@/src/components/Icon";
import { colors, radius, textStyles } from "@/src/theme";

type ListProps = {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

export const GroupedList: React.FC<ListProps> = ({ children, style, testID }) => {
  const rows = React.Children.toArray(children).filter(Boolean);
  return (
    <View style={[styles.card, style]} testID={testID}>
      {rows.map((row, i) => (
        <View key={i} style={i < rows.length - 1 ? styles.divided : null}>
          {row}
        </View>
      ))}
    </View>
  );
};

type RowProps = {
  title: string;
  /** Second line, 13 in secondary text. */
  subtitle?: string;
  /** Value on the right, 14.5 in secondary text. */
  value?: string;
  /**
   * How many lines the value may take. One by default. Rows that show text
   * the user typed pass more, so a long answer wraps instead of being cut.
   */
  valueNumberOfLines?: number;
  /** Leading icon, 20 in secondary text. */
  icon?: IconName;
  /** Trailing chevron-right. Defaults to true when the row is pressable. */
  chevron?: boolean;
  /** Negative title and leading icon. */
  destructive?: boolean;
  /** A control on the right, such as a Switch or an icon button. */
  right?: React.ReactNode;
  onPress?: () => void;
  /** Taller rows, for example 64 in the conversations list. */
  minHeight?: number;
  /** Keep the title on one line with an ellipsis (single line metadata only). */
  titleNumberOfLines?: number;
  testID?: string;
  accessibilityLabel?: string;
};

export const ListRow: React.FC<RowProps> = ({
  title,
  subtitle,
  value,
  icon,
  chevron,
  destructive = false,
  right,
  onPress,
  minHeight = 56,
  titleNumberOfLines,
  valueNumberOfLines = 1,
  testID,
  accessibilityLabel,
}) => {
  const showChevron = chevron ?? (!!onPress && !right);
  const body = (
    <>
      {icon ? (
        <Icon name={icon} size={20} color={destructive ? colors.negative : colors.textSecondary} />
      ) : null}
      <View style={styles.texts}>
        <Text
          style={[textStyles.rowTitle, { color: destructive ? colors.negative : colors.text }]}
          numberOfLines={titleNumberOfLines}
        >
          {title}
        </Text>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      </View>
      {value ? (
        <Text
          style={[styles.valueText, valueNumberOfLines > 1 && styles.valueWrapping]}
          numberOfLines={valueNumberOfLines}
        >
          {value}
        </Text>
      ) : null}
      {right}
      {showChevron ? <Icon name="chevron-right" size={18} color={colors.textSecondary} /> : null}
    </>
  );

  if (!onPress) {
    return (
      <View style={[styles.row, { minHeight }]} testID={testID}>
        {body}
      </View>
    );
  }
  return (
    <Pressable
      onPress={onPress}
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || [title, value, subtitle].filter(Boolean).join(", ")}
      style={({ pressed }) => [styles.row, { minHeight }, pressed && styles.pressed]}
    >
      {body}
    </Pressable>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.card,
    paddingHorizontal: 16,
  },
  divided: { borderBottomWidth: 1, borderBottomColor: colors.border },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 10,
  },
  pressed: { opacity: 0.6 },
  texts: { flex: 1, minWidth: 0 },
  subtitle: { ...textStyles.secondarySmall, color: colors.textSecondary, marginTop: 2 },
  valueText: { fontFamily: textStyles.secondary.fontFamily, fontSize: 14.5, lineHeight: 20, color: colors.textSecondary, maxWidth: "45%" },
  valueWrapping: { maxWidth: "58%", textAlign: "right" },
});
