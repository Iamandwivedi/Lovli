// More tools (spec 5.9). The tab keeps its route name, `more`.
//
// The heading, then a grid of six tools: two columns, one below 340 wide.
// Each card opens the shared tool screen. Ask Lovli is a tab, not a card.
//
// Gone with the redesign (section 8): the section labels, the Recent strip,
// the Premium row, and the separate cards for Read the signals, The other
// side, Fair verdict and Breakup clarity.
import React from "react";
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { useRouter } from "expo-router";
import { Icon } from "@/src/components/Icon";
import { Screen } from "@/src/components/Screen";
import { useFocusRing } from "@/src/components/focus";
import { TOOLS, TOOL_ORDER, ToolConfig, toolHref } from "@/src/constants/tools";
import { colors, fonts, layout, radius, textScaleCap, textStyles } from "@/src/theme";

const ToolCard: React.FC<{ tool: ToolConfig; onPress: () => void }> = ({ tool, onPress }) => {
  const { focusProps, ringStyle } = useFocusRing();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${tool.title}. ${tool.line}`}
      testID={`more-card-${tool.cardId}`}
      {...focusProps}
      style={({ pressed }) => [styles.card, pressed && styles.cardPressed, ringStyle]}
    >
      <View style={styles.tile}>
        <Icon name={tool.icon} size={20} color={colors.brand} />
      </View>
      <View>
        <Text style={styles.title}>{tool.title}</Text>
        <Text style={styles.line}>{tool.line}</Text>
      </View>
    </Pressable>
  );
};

export default function MoreScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const columns = width < layout.narrowWidth ? 1 : 2;

  // Rows of cards, so the two cards in a row are always the same height.
  const rows: ToolConfig[][] = [];
  TOOL_ORDER.forEach((id, i) => {
    if (i % columns === 0) rows.push([]);
    rows[rows.length - 1].push(TOOLS[id]);
  });

  return (
    <Screen testID="more-page" bottomTabSpacing contentStyle={styles.content}>
      <View style={styles.header}>
        <Text maxFontSizeMultiplier={textScaleCap.heading} style={styles.h1} accessibilityRole="header" testID="more-heading">
          More tools
        </Text>
        <Text style={styles.subline}>For when you need more than a reply.</Text>
      </View>

      <View style={styles.grid} testID="more-grid">
        {rows.map((row, r) => (
          <View key={r} style={styles.row}>
            {row.map((tool) => (
              <ToolCard key={tool.id} tool={tool} onPress={() => router.push(toolHref(tool.id))} />
            ))}
          </View>
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  // The Screen's own 16 gap is off: this screen sets every distance itself.
  content: { gap: 0 },
  header: { paddingTop: 4 },
  h1: { ...textStyles.h1, color: colors.text },
  subline: { ...textStyles.bodySmall, color: colors.textSecondary, marginTop: 2 },
  grid: { marginTop: 20, gap: 12 },
  row: { flexDirection: "row", gap: 12 },
  card: {
    flex: 1,
    minWidth: 0,
    minHeight: 132,
    padding: 16,
    gap: 10,
    borderRadius: radius.card,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  cardPressed: { opacity: 0.6 },
  tile: {
    width: 40,
    height: 40,
    borderRadius: radius.small,
    backgroundColor: colors.brandTint,
    alignItems: "center",
    justifyContent: "center",
  },
  title: { fontFamily: fonts.bold, fontSize: 16, lineHeight: 21, color: colors.text },
  line: { fontFamily: fonts.regular, fontSize: 13.5, lineHeight: 19, color: colors.textSecondary, marginTop: 3 },
});
