// Composer: the one input used by Reply home and every tool (spec 5.2, and
// the states in 6.1 and 6.2). White, 1px `inputEdge`, radius 20, padding 14.
// Focused: 2px cobalt border. Invalid: 1px negative border and a message.
//
// It is presentational: the screen owns the text, the screenshots and what
// each action does. Input is always preserved when something fails.
//
// Top to bottom: the screenshot row (when there is one), the pasted message
// blocks, the text area (16 / 24, grows to 6 lines, then scrolls inside), an
// inline message or banner, then the two action buttons. While a reply is
// being written (`locked`) the action row is hidden.
//
// "Paste a message" does not drop the clipboard into the text area. Each
// paste becomes a quote block: who said it ("Their message" by default, a tap
// on the label flips it to "My message") and the text, three lines at most.
import React, { forwardRef, useState } from "react";
import {
  Image,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  View,
  ViewStyle,
  useWindowDimensions,
} from "react-native";
import { Banner, BannerAction, BannerVariant } from "@/src/components/Banner";
import { Icon, IconName } from "@/src/components/Icon";
import { LinkButton } from "@/src/components/LinkButton";
import { LoadingDots } from "@/src/components/LoadingDots";
import { useFocusRing } from "@/src/components/focus";
import { colors, fontFor, fonts, radius, textScaleCap } from "@/src/theme";
import { composerActionsStacked } from "@/src/utils/reply-logic";

// "reading" and "unreadable" are in the design but need the backend to read a
// screenshot before sending (decision 5), so they are not built yet.
export type ComposerShotStatus = "uploading" | "added" | "failed";

export type ComposerShot = {
  id: string;
  /** Local image uri. Null draws the placeholder bars. */
  uri: string | null;
  status: ComposerShotStatus;
};

export type QuoteSpeaker = "them" | "me";

/** One pasted message. `speaker` says whose message it is. */
export type ComposerQuote = { id: string; text: string; speaker: QuoteSpeaker };

export const QUOTE_LABEL: Record<QuoteSpeaker, string> = {
  them: "Their message",
  me: "My message",
};

export type ComposerBanner = {
  variant: BannerVariant;
  title: string;
  body?: string;
  actions?: BannerAction[];
};

type Props = {
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  /** Min height of the text area: 48 on Reply home, 72 on the tool screens. */
  minTextHeight?: number;
  shots?: ComposerShot[];
  onUpload: () => void;
  onPaste: () => void;
  onRemoveShot?: (id: string) => void;
  onReplaceShot?: (id: string) => void;
  onRetryShot?: (id: string) => void;
  onCancelShot?: (id: string) => void;
  /** Pasted messages, in the order they were pasted. */
  quotes?: ComposerQuote[];
  /** Flip a block between "Their message" and "My message". */
  onToggleQuote?: (id: string) => void;
  onRemoveQuote?: (id: string) => void;
  /** Unsupported file, screenshots unavailable, or offline. */
  banner?: ComposerBanner | null;
  /** Invalid input message. Show it when the field loses focus. */
  error?: string | null;
  /** A reply is being written: no editing, action row hidden. */
  locked?: boolean;
  onFocus?: () => void;
  onBlur?: () => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

export const COMPOSER_PLACEHOLDER = "Paste their last text or tell me what's happening...";

const LINE = 24;
const MAX_LINES = 6;

const ActionButton: React.FC<{
  icon: IconName;
  label: string;
  onPress: () => void;
  testID?: string;
}> = ({ icon, label, onPress, testID }) => {
  const { focusProps, ringStyle } = useFocusRing();
  return (
    <Pressable
      onPress={onPress}
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      {...focusProps}
      style={({ pressed }) => [styles.action, pressed && styles.actionPressed, ringStyle]}
    >
      <Icon name={icon} size={17} color={colors.brand} />
      <Text maxFontSizeMultiplier={textScaleCap.control} style={styles.actionLabel} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
};

const Thumbnail: React.FC<{
  shot: ComposerShot;
  onRemove?: () => void;
}> = ({ shot, onRemove }) => (
  <View style={styles.thumbWrap}>
    <View
      style={styles.thumb}
      accessible
      accessibilityRole="image"
      accessibilityLabel="Chat screenshot"
    >
      {shot.uri ? (
        <Image source={{ uri: shot.uri }} style={styles.thumbImage} resizeMode="cover" />
      ) : (
        <View style={styles.thumbBars}>
          <View style={[styles.bar, styles.barIn, { width: 26 }]} />
          <View style={[styles.bar, styles.barOut, { width: 22 }]} />
          <View style={[styles.bar, styles.barIn, { width: 32 }]} />
          <View style={[styles.bar, styles.barOut, { width: 18 }]} />
        </View>
      )}
      {shot.status === "uploading" ? (
        <View style={[styles.thumbOverlay, { backgroundColor: colors.thumbBusyOverlay }]}>
          <LoadingDots />
        </View>
      ) : null}
      {shot.status === "failed" ? (
        <View style={[styles.thumbOverlay, { backgroundColor: colors.thumbFailedOverlay }]}>
          <Icon name="alert-triangle" size={20} color={colors.negative} />
        </View>
      ) : null}
    </View>
    {shot.status === "added" && onRemove ? (
      <Pressable
        onPress={onRemove}
        accessibilityRole="button"
        accessibilityLabel="Remove screenshot"
        style={styles.removeHit}
        testID="upload-remove-button"
      >
        <View style={styles.removeDot}>
          <Icon name="x" size={12} color={colors.onBrand} />
        </View>
      </Pressable>
    ) : null}
  </View>
);

const QuoteBlock: React.FC<{
  quote: ComposerQuote;
  locked: boolean;
  onToggle?: () => void;
  onRemove?: () => void;
}> = ({ quote, locked, onToggle, onRemove }) => {
  const label = QUOTE_LABEL[quote.speaker];
  const other = QUOTE_LABEL[quote.speaker === "them" ? "me" : "them"];
  return (
    <View style={styles.quote} testID="composer-quote">
      <View style={styles.quoteTexts}>
        <Pressable
          onPress={onToggle}
          disabled={locked || !onToggle}
          hitSlop={{ top: 12, bottom: 8, left: 12, right: 12 }}
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityHint={`Changes this to ${other}`}
          style={styles.quoteLabelHit}
          testID="composer-quote-label"
        >
          <Text style={styles.quoteLabel}>{label}</Text>
        </Pressable>
        <Text
          style={[styles.quoteText, { fontFamily: fontFor(quote.text) }]}
          numberOfLines={3}
          ellipsizeMode="tail"
        >
          {quote.text}
        </Text>
      </View>
      {onRemove && !locked ? (
        <Pressable
          onPress={onRemove}
          accessibilityRole="button"
          accessibilityLabel="Remove message"
          style={styles.quoteRemoveHit}
          testID="composer-quote-remove"
        >
          <View style={styles.removeDot}>
            <Icon name="x" size={12} color={colors.onBrand} />
          </View>
        </Pressable>
      ) : null}
    </View>
  );
};

export const Composer = forwardRef<TextInput, Props>(function Composer(
  {
    value,
    onChangeText,
    placeholder = COMPOSER_PLACEHOLDER,
    minTextHeight = 48,
    shots = [],
    onUpload,
    onPaste,
    onRemoveShot,
    onReplaceShot,
    onRetryShot,
    onCancelShot,
    quotes = [],
    onToggleQuote,
    onRemoveQuote,
    banner,
    error,
    locked = false,
    onFocus,
    onBlur,
    style,
    testID = "composer",
  },
  ref,
) {
  const { width, fontScale } = useWindowDimensions();
  const [focused, setFocused] = useState(false);
  const borderWidth = focused ? 2 : 1;
  const borderColor = focused ? colors.brand : error ? colors.negative : colors.inputEdge;

  const first = shots[0];
  const allAdded = shots.length > 0 && shots.every((s) => s.status === "added");
  const several = shots.length > 1 && allAdded;

  let statusText: string | null = null;
  let statusColor: string = colors.text;
  let statusLine: string | null = null;
  let links: { label: string; onPress: () => void }[] = [];
  if (first) {
    if (several) {
      statusText = `${shots.length} added`;
      statusColor = colors.positive;
      statusLine = "In order";
    } else if (first.status === "uploading") {
      statusText = "Uploading screenshot";
      statusLine = "Almost there";
      if (onCancelShot) links = [{ label: "Cancel", onPress: () => onCancelShot(first.id) }];
    } else if (first.status === "failed") {
      statusText = "Upload failed";
      statusColor = colors.negative;
      statusLine = "Your note is still here";
      if (onRetryShot) links.push({ label: "Try again", onPress: () => onRetryShot(first.id) });
      if (onRemoveShot) links.push({ label: "Remove", onPress: () => onRemoveShot(first.id) });
    } else {
      statusText = "1 screenshot added";
      statusColor = colors.positive;
      if (onReplaceShot) links = [{ label: "Replace", onPress: () => onReplaceShot(first.id) }];
    }
  }

  return (
    <View
      style={[styles.box, { borderWidth, borderColor, padding: 14 - (borderWidth - 1) }, style]}
      testID={testID}
    >
      {first ? (
        <View style={styles.shotRow} testID="upload-preview">
          {shots.map((shot) => (
            <Thumbnail
              key={shot.id}
              shot={shot}
              onRemove={onRemoveShot && !locked ? () => onRemoveShot(shot.id) : undefined}
            />
          ))}
          <View style={styles.shotStatus}>
            <View style={styles.statusRow}>
              {allAdded && !several ? <Icon name="check" size={16} color={colors.positive} /> : null}
              <Text style={[styles.statusText, { color: statusColor }]}>{statusText}</Text>
            </View>
            {statusLine ? <Text style={styles.statusLine}>{statusLine}</Text> : null}
            {links.length > 0 && !locked ? (
              <View style={styles.statusLinks}>
                {links.map((l) => (
                  <LinkButton key={l.label} label={l.label} onPress={l.onPress} />
                ))}
              </View>
            ) : null}
          </View>
        </View>
      ) : null}

      {quotes.length > 0 ? (
        <View style={styles.quotes}>
          {quotes.map((quote) => (
            <QuoteBlock
              key={quote.id}
              quote={quote}
              locked={locked}
              onToggle={onToggleQuote ? () => onToggleQuote(quote.id) : undefined}
              onRemove={onRemoveQuote ? () => onRemoveQuote(quote.id) : undefined}
            />
          ))}
        </View>
      ) : null}

      <TextInput
        ref={ref}
        // The field stops growing with the heading sizes, so its placeholder
        // still fits at the larger accessibility text sizes.
        maxFontSizeMultiplier={textScaleCap.control}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.textSecondary}
        cursorColor={colors.brand}
        selectionColor={colors.brand}
        multiline
        editable={!locked}
        scrollEnabled
        textAlignVertical="top"
        accessibilityLabel={placeholder}
        onFocus={() => {
          setFocused(true);
          onFocus?.();
        }}
        onBlur={() => {
          setFocused(false);
          onBlur?.();
        }}
        testID="manual-text-input"
        style={[
          styles.input,
          { fontFamily: fontFor(value), minHeight: minTextHeight, maxHeight: LINE * MAX_LINES },
        ]}
      />

      {error ? (
        <View style={styles.errorRow} accessibilityRole="alert">
          <Icon name="alert-triangle" size={15} color={colors.negative} />
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : null}

      {banner ? (
        <Banner
          variant={banner.variant}
          title={banner.title}
          body={banner.body}
          actions={banner.actions}
          style={styles.banner}
        />
      ) : null}

      {locked ? null : (
        // Side by side where both labels fit, stacked where they would be cut.
        <View style={[styles.actions, composerActionsStacked(width, fontScale) && styles.actionsStacked]}>
          <ActionButton icon="image-up" label="Upload screenshot" onPress={onUpload} testID="upload-area" />
          <ActionButton icon="clipboard" label="Paste a message" onPress={onPaste} testID="capture-paste" />
        </View>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  box: { backgroundColor: colors.surface, borderRadius: radius.large },
  shotRow: { flexDirection: "row", alignItems: "flex-start", gap: 14, marginBottom: 12, paddingTop: 4 },
  thumbWrap: { width: 60, height: 76 },
  thumb: {
    width: 60,
    height: 76,
    borderRadius: radius.small,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bg,
    overflow: "hidden",
  },
  thumbImage: { width: "100%", height: "100%" },
  thumbBars: { flex: 1, gap: 5, paddingVertical: 10, paddingHorizontal: 8 },
  bar: { height: 6, borderRadius: 3 },
  barIn: { alignSelf: "flex-start", backgroundColor: colors.skeleton },
  barOut: { alignSelf: "flex-end", backgroundColor: colors.skeletonOnTintStrong },
  thumbOverlay: { ...StyleSheet.absoluteFillObject, alignItems: "center", justifyContent: "center" },
  // The visible circle is 22. The hit area is 44.
  removeHit: {
    position: "absolute",
    right: -14,
    top: -14,
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  removeDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.text,
    alignItems: "center",
    justifyContent: "center",
  },
  shotStatus: { flex: 1, gap: 2, paddingTop: 4 },
  statusRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  statusText: { fontFamily: fonts.bold, fontSize: 14, lineHeight: 20, flexShrink: 1 },
  statusLine: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.textSecondary },
  statusLinks: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: -4, marginBottom: -12, marginLeft: -6 },
  quotes: { gap: 8, marginBottom: 12 },
  quote: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 4,
    backgroundColor: colors.bg,
    borderRadius: radius.small,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  quoteTexts: { flex: 1, minWidth: 0 },
  quoteLabelHit: { alignSelf: "flex-start" },
  quoteLabel: { fontFamily: fonts.bold, fontSize: 12.5, lineHeight: 17, color: colors.textSecondary },
  quoteText: { fontSize: 15, lineHeight: 21.75, color: colors.text, marginTop: 2 },
  // The visible circle is 22. The hit area is 44, pulled back with negative
  // margins so the block does not grow.
  quoteRemoveHit: {
    width: 44,
    height: 44,
    marginTop: -11,
    marginRight: -13,
    marginBottom: -11,
    alignItems: "center",
    justifyContent: "center",
  },
  input: {
    fontSize: 16,
    lineHeight: LINE,
    color: colors.text,
    padding: 0,
  },
  errorRow: { flexDirection: "row", alignItems: "flex-start", gap: 6, marginTop: 8 },
  errorText: { flex: 1, fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18, color: colors.negative },
  banner: { marginTop: 10 },
  actions: { flexDirection: "row", gap: 8, marginTop: 12 },
  actionsStacked: { flexDirection: "column" },
  action: {
    flex: 1,
    minWidth: 0,
    minHeight: 44,
    paddingHorizontal: 6,
    borderRadius: radius.inner,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  actionPressed: { backgroundColor: colors.disabledFill },
  actionLabel: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18, color: colors.text, flexShrink: 1 },
});
