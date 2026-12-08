// The person chip: it says whose notes are in use. Height 44, pill, white,
// hairline border, padding 0 14 0 6, gap 8: avatar 32, a lead word and the
// name in 700, then "Change" in cobalt 600. A caption can sit beside it in
// 12.5 secondary text. With nobody selected it shows a user icon circle and
// "No one in particular".
import React from "react";
import { Pressable, StyleProp, StyleSheet, Text, View, ViewStyle } from "react-native";
import { Avatar } from "@/src/components/Avatar";
import { Icon } from "@/src/components/Icon";
import { useFocusRing } from "@/src/components/focus";
import { colors, fontFor, fonts, radius, textScaleCap } from "@/src/theme";

type ContextProps = {
  /** The selected person's name, or null for nobody. */
  name: string | null;
  personId?: string | null;
  /** The word before the name: "Texting" on Reply home, "About" in Ask Lovli. */
  lead?: string;
  /** Shown beside the chip, for example "Using what you saved about her". */
  caption?: string;
  /** The Ask Lovli pill: avatar 30 and 12 on the right, where Reply has 32 and 14. */
  compact?: boolean;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

export const NO_ONE_LABEL = "No one in particular";

export const PersonContextChip: React.FC<ContextProps> = ({
  name,
  personId,
  lead = "Texting",
  caption,
  compact = false,
  onPress,
  style,
  testID,
}) => {
  const { focusProps, ringStyle } = useFocusRing();
  const spoken = name ? `${lead} ${name}. Change` : `${NO_ONE_LABEL}. Change`;
  return (
    <View style={[styles.contextRow, style]}>
      <Pressable
        onPress={onPress}
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={caption ? `${spoken}. ${caption}` : spoken}
        {...focusProps}
        style={({ pressed }) => [
          styles.contextChip,
          compact && styles.contextChipCompact,
          pressed && styles.pressed,
          ringStyle,
        ]}
      >
        {name ? (
          <Avatar name={name} id={personId} size={compact ? 30 : 32} />
        ) : (
          <View style={[styles.nobody, compact && styles.nobodyCompact]}>
            <Icon name="user" size={16} color={colors.textSecondary} />
          </View>
        )}
        {name ? (
          <Text maxFontSizeMultiplier={textScaleCap.control} style={styles.contextText} numberOfLines={1}>
            {lead}{" "}
            <Text style={{ fontFamily: fontFor(name, "bold") }}>{name}</Text>
          </Text>
        ) : (
          <Text maxFontSizeMultiplier={textScaleCap.control} style={styles.contextText} numberOfLines={1}>
            {NO_ONE_LABEL}
          </Text>
        )}
        <Text maxFontSizeMultiplier={textScaleCap.control} style={styles.change}>Change</Text>
      </Pressable>
      {caption ? (
        <Text style={styles.caption} accessible={false}>
          {caption}
        </Text>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  // The caption sits beside the chip where there is room for it (about 72
  // wide after the chip). Where there is not, it drops to its own line under
  // the chip, so the chip keeps its full label on a narrow phone.
  contextRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 10, rowGap: 6 },
  contextChip: {
    height: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingLeft: 6,
    paddingRight: 14,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    flexShrink: 1,
    maxWidth: "100%",
  },
  contextChipCompact: { paddingRight: 12 },
  pressed: { backgroundColor: colors.bg },
  nobodyCompact: { width: 30, height: 30, borderRadius: 15 },
  nobody: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  contextText: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, color: colors.text, flexShrink: 1 },
  change: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 20, color: colors.brand },
  caption: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 72,
    fontFamily: fonts.regular,
    fontSize: 12.5,
    lineHeight: 17,
    color: colors.textSecondary,
  },
});
