// Chat bubble: max width 82 percent, padding 11 15, text 15 / 1.45.
//   incoming: white (ivory when it sits inside a white card), hairline border,
//             radius 20 20 20 6, left aligned.
//   pick:     brand tint, radius 20 20 6 20, right aligned, with the label
//             "Lovli's pick" above it.
//   user:     the user's own message in Ask Lovli. Cobalt fill, white text.
//   failed:   a user message that did not send. White fill, 1.5px negative
//             border, normal text colour.
// Emoji appear only inside message text, which is what these hold.
import React from "react";
import { StyleProp, StyleSheet, Text, View, ViewStyle } from "react-native";
import { colors, fontFor, fonts } from "@/src/theme";

type Variant = "incoming" | "pick" | "user" | "failed";

type Props = {
  text: string;
  variant?: Variant;
  /** Incoming only: the bubble sits inside a white card, so it turns ivory. */
  onCard?: boolean;
  /** The parent already limits the width, so the bubble may fill it. */
  fill?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

export const PICK_LABEL = "Lovli's pick";

export const ChatBubble: React.FC<Props> = ({
  text,
  variant = "incoming",
  onCard = false,
  fill = false,
  style,
  testID,
}) => {
  const right = variant !== "incoming";
  return (
    <View style={[right ? styles.alignRight : styles.alignLeft, style]} testID={testID}>
      {variant === "pick" ? <Text style={styles.pickLabel}>{PICK_LABEL}</Text> : null}
      <View
        style={[
          styles.bubble,
          fill && styles.fill,
          variant === "incoming" && styles.incoming,
          variant === "incoming" && onCard && styles.incomingOnCard,
          variant === "pick" && styles.pick,
          variant === "user" && styles.user,
          variant === "failed" && styles.failed,
        ]}
      >
        <Text
          style={[
            styles.text,
            { fontFamily: fontFor(text) },
            variant === "user" && { color: colors.onBrand },
          ]}
        >
          {text}
        </Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  alignLeft: { alignItems: "flex-start" },
  alignRight: { alignItems: "flex-end" },
  bubble: { maxWidth: "82%", paddingVertical: 11, paddingHorizontal: 15 },
  fill: { maxWidth: "100%" },
  incoming: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderBottomRightRadius: 20,
    borderBottomLeftRadius: 6,
  },
  incomingOnCard: { backgroundColor: colors.bg },
  pick: {
    backgroundColor: colors.brandTint,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderBottomRightRadius: 6,
    borderBottomLeftRadius: 20,
  },
  user: {
    backgroundColor: colors.brand,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderBottomRightRadius: 6,
    borderBottomLeftRadius: 20,
  },
  failed: {
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.negative,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderBottomRightRadius: 6,
    borderBottomLeftRadius: 20,
  },
  text: { fontSize: 15, lineHeight: 21.75, color: colors.text },
  pickLabel: {
    fontFamily: fonts.bold,
    fontSize: 12.5,
    lineHeight: 16,
    color: colors.brand,
    marginBottom: 4,
  },
});
