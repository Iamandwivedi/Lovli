// The Writing state of /replies (spec 5.4), also used by the example flow.
// Lovli's avatar with the status and the loading dots, who it is for, then
// skeletons in the shape of the result, and a quiet line pinned at the bottom.
// The status is a polite live region, so a screen reader announces each step.
import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { Banner } from "@/src/components/Banner";
import { LoadingDots } from "@/src/components/LoadingDots";
import { LovliAvatar } from "@/src/components/LovliAvatar";
import { Skeleton } from "@/src/components/Skeleton";
import { stripEllipsis } from "@/src/utils/reply-logic";
import { colors, fontFor, fonts, radius } from "@/src/theme";

type Props = {
  /** The current step, for example "Reading the conversation". */
  status: string;
  /** "For Aanya · Hinglish", or only the language with nobody selected. */
  forLine?: string;
  /** Still waiting after about 10 seconds. */
  slow?: boolean;
  onKeepWaiting?: () => void;
  onCancel?: () => void;
};

export const WritingView: React.FC<Props> = ({ status, forLine, slow = false, onKeepWaiting, onCancel }) => {
  const label = stripEllipsis(status);
  return (
    <View style={styles.root} testID="staged-loader">
      <View style={styles.statusRow}>
        <LovliAvatar size={36} />
        <View
          style={styles.statusTexts}
          accessible
          accessibilityRole="text"
          accessibilityLiveRegion="polite"
          accessibilityLabel={forLine ? `${label}. ${forLine}` : label}
        >
          <View style={styles.statusLine}>
            <Text style={styles.status} testID="writing-status">
              {label}
            </Text>
            <LoadingDots />
          </View>
          {forLine ? (
            <Text style={[styles.forLine, { fontFamily: fontFor(forLine) }]} testID="writing-for">
              {forLine}
            </Text>
          ) : null}
        </View>
      </View>

      {slow ? (
        <Banner
          variant="info"
          title="Still working on it"
          body="This is taking longer than usual."
          actions={[
            ...(onKeepWaiting ? [{ label: "Keep waiting", onPress: onKeepWaiting, testID: "slow-keep-waiting" }] : []),
            ...(onCancel ? [{ label: "Cancel", onPress: onCancel, testID: "slow-cancel" }] : []),
          ]}
          style={styles.slow}
          testID="slow-banner"
        />
      ) : null}

      <View style={styles.skeletons} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <View style={styles.pickBlock}>
          <Skeleton width="34%" tone="tintStrong" />
          <Skeleton width="100%" tone="tint" />
          <Skeleton width="72%" tone="tint" />
          <Skeleton width="100%" height={44} radius={22} tone="tint" style={styles.pill} />
        </View>
        <View style={styles.card}>
          <Skeleton width="26%" />
          <Skeleton width="92%" />
          <Skeleton width="58%" />
        </View>
        <View style={styles.card}>
          <Skeleton width="30%" />
          <Skeleton width="84%" />
        </View>
      </View>

      <View style={styles.flex} />
      <Text style={styles.footnote}>This usually takes a few seconds.</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1, minHeight: 16 },
  statusRow: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 8 },
  statusTexts: { flex: 1, minWidth: 0 },
  // A long status wraps onto a second line and the dots stay beside it.
  statusLine: { flexDirection: "row", alignItems: "center", gap: 8 },
  status: { fontFamily: fonts.bold, fontSize: 17, lineHeight: 23, color: colors.text, flexShrink: 1 },
  forLine: { fontSize: 13.5, lineHeight: 19, color: colors.textSecondary, marginTop: 2 },
  slow: { marginTop: 16 },
  skeletons: { marginTop: 24, gap: 12 },
  pickBlock: { borderRadius: radius.large, backgroundColor: colors.brandTint, padding: 18, gap: 12 },
  pill: { marginTop: 6 },
  card: {
    borderRadius: radius.card,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    gap: 10,
  },
  footnote: {
    fontFamily: fonts.regular,
    fontSize: 13.5,
    lineHeight: 20,
    color: colors.textSecondary,
    textAlign: "center",
    paddingBottom: 12,
  },
});
