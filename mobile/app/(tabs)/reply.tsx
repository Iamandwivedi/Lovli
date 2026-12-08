// Reply home (spec 5.2). Top to bottom: the wordmark header with the
// allowance chip and the profile avatar, the greeting, one top block (the
// example card, the pick up card or the inspiration chips), a flexible gap
// that pins the rest low, then the person chip, the composer, the language
// button with "Get replies", and the link to What Lovli keeps. All of it
// sits above the floating bottom navigation.
//
// The draft lives in ReplyDraftContext, so it survives pushing /replies, a
// failed generation and the limit sheet. "Get replies" starts the request
// there and pushes /replies, which shows Writing and then Your replies.
import React, { useCallback, useState } from "react";
import { Keyboard, Linking, Pressable, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { AppHeader } from "@/src/components/AppHeader";
import { Avatar } from "@/src/components/Avatar";
import { Badge } from "@/src/components/Badge";
import { Banner } from "@/src/components/Banner";
import { Button } from "@/src/components/Button";
import { Card } from "@/src/components/Card";
import { ChatBubble } from "@/src/components/ChatBubble";
import { Chip } from "@/src/components/Chip";
import { Composer, ComposerBanner } from "@/src/components/Composer";
import { Icon } from "@/src/components/Icon";
import { LanguageButton } from "@/src/components/LanguageButton";
import { LinkButton } from "@/src/components/LinkButton";
import { PersonContextChip } from "@/src/components/PersonChip";
import { Screen } from "@/src/components/Screen";
import { SectionLabel } from "@/src/components/SectionLabel";
import { useFocusRing } from "@/src/components/focus";
import { DailyLimitHost } from "@/src/components/reply/DailyLimitHost";
import { LanguageSheet } from "@/src/components/reply/LanguageSheet";
import { PersonSheet } from "@/src/components/reply/PersonSheet";
import { languageLabel } from "@/src/constants/languages";
import { useAuth } from "@/src/context/AuthContext";
import { useReplyDraft } from "@/src/context/ReplyDraftContext";
import { useAiConsentGate } from "@/src/hooks/useAiConsent";
import { useComposerActions } from "@/src/hooks/useComposerActions";
import { useKeyboardVisible } from "@/src/hooks/useKeyboardVisible";
import { useOnline } from "@/src/hooks/useOnline";
import {
  GENERATION_BANNERS,
  allowanceLabel,
  continueWithLabel,
  homeTopBlock,
  isReplyInputEmpty,
  isReplyInputValid,
  lastConversationLine,
  pickupButtonsStacked,
  recentPerson,
  remainingReplies,
} from "@/src/utils/reply-logic";
import { colors, fontFor, fonts, textScaleCap, textStyles } from "@/src/theme";

// Decision 20. A tap selects one and sends it as the situation. The last one
// opens its tool instead.
const SITUATIONS = ["Chat went dry", "Mixed signals", "Ask them out"] as const;
const IMPROVE_MY_TEXT = "Improve my text";

const INVALID_MESSAGE = "Give me a bit more. Paste their message or describe what happened.";

export default function ReplyScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const draft = useReplyDraft();
  const keyboardVisible = useKeyboardVisible();
  const online = useOnline();
  const privacyFocus = useFocusRing();

  const [personSheetOpen, setPersonSheetOpen] = useState(false);
  const [languageSheetOpen, setLanguageSheetOpen] = useState(false);
  // The invalid message shows when the field loses focus, not on every keystroke.
  const [blurred, setBlurred] = useState(false);

  const { refresh } = draft;
  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh]),
  );

  const actions = useComposerActions({ onImage: draft.attachImage, onPasted: draft.addQuote });

  const firstName = (user?.name || "").trim().split(/\s+/)[0] || null;
  const addedShots = draft.shots.filter((s) => s.status === "added").length;
  const inputState = { typed: draft.text, shotCount: addedShots, quoteCount: draft.quotes.length };
  const hasInput = !isReplyInputEmpty({ ...inputState, shotCount: draft.shots.length });
  const valid = isReplyInputValid(inputState);
  const uploading = draft.shots.some((s) => s.status === "uploading");
  const writing = draft.status === "writing";
  const showInvalid =
    blurred && !valid && draft.text.trim().length > 0 && draft.shots.length === 0 && draft.quotes.length === 0;

  const ensureConsent = useAiConsentGate();
  const recent = recentPerson(draft.people, draft.lastPersonId);
  const { width, fontScale } = useWindowDimensions();
  const pickupStacked = !!recent && pickupButtonsStacked(width, recent.nickname, fontScale);
  const topBlock = homeTopBlock({
    hasInput,
    hasRealReply: draft.hasRealReply,
    personSelected: !!draft.person,
    hasRecentPerson: !!recent,
    personDismissed: draft.personDismissed,
    situationSelected: !!draft.situation,
  });

  const getReplies = async (toneHint?: string | null) => {
    if (!valid || !online || uploading || writing) return;
    Keyboard.dismiss();
    // Free plan with nothing left: the sheet, with the input still here.
    if (draft.usageReady && remainingReplies(draft.usage) <= 0) {
      draft.openLimit();
      return;
    }
    // No yes on record yet: the consent screen, and nothing is sent without one.
    if (!(await ensureConsent())) return;
    draft.generate(toneHint);
    router.push("/replies");
  };

  const openPersonSheet = () => {
    Keyboard.dismiss();
    setPersonSheetOpen(true);
  };

  // ---- Messages inside the composer (6.1 and 6.2) ----
  let composerBanner: ComposerBanner | null = null;
  if (draft.shotProblem === "unsupported") {
    composerBanner = {
      variant: "error",
      title: "That file type won't work",
      body: "Use a PNG or JPG screenshot, or paste the text.",
    };
  } else if (actions.pickerUnavailable) {
    composerBanner = {
      variant: "caution",
      title: "Screenshots aren't working right now",
      body: "You can still paste or type the message.",
    };
  } else if (!online) {
    composerBanner = {
      variant: "caution",
      title: "You're offline",
      body: "Your message is saved here. Try again when you're back online.",
    };
  }

  const failure = draft.banner ? GENERATION_BANNERS[draft.banner.kind] : null;
  const personCaption = draft.person
    ? draft.notesPrefs.use_notes
      ? `Using what you saved about ${draft.person.nickname}`
      : "Not using anyone's notes"
    : "Not using anyone's notes";
  const showPersonChip = draft.person
    ? true
    : draft.people.length > 0 && topBlock !== "pickup";

  return (
    <Screen
      testID="reply-page"
      bottomTabSpacing
      contentStyle={styles.content}
    >
      <AppHeader
        credits={draft.usageReady ? { text: allowanceLabel(draft.usage) } : undefined}
        onCreditsPress={() => router.push({ pathname: "/paywall", params: { source: "direct" } })}
      />

      {/* Greeting. With the keyboard open it folds to one line. */}
      <View style={styles.greeting}>
        <View
          accessible
          accessibilityRole="header"
          accessibilityLabel={`${firstName ? `Hey ${firstName}.` : "Hey there."} What's going on?`}
          testID="reply-greeting"
        >
          {keyboardVisible ? null : (
            <Text maxFontSizeMultiplier={textScaleCap.heading} style={styles.h1} testID="reply-greeting-line1">
              {firstName ? (
                <>
                  {"Hey "}
                  <Text style={{ color: colors.brand, fontFamily: fontFor(firstName, "bold") }}>{firstName}</Text>
                  {"."}
                </>
              ) : (
                "Hey there."
              )}
            </Text>
          )}
          <Text maxFontSizeMultiplier={textScaleCap.heading} style={keyboardVisible ? styles.h1Compact : styles.h1}>{"What's going on?"}</Text>
        </View>
        {keyboardVisible ? null : (
          <Text style={styles.subline} testID="reply-subline">
            {"Show me the chat. I'll help you with the reply."}
          </Text>
        )}
      </View>

      {/* Exactly one top block. Hidden while the keyboard is open. */}
      {keyboardVisible || topBlock === "none" ? null : (
        <View style={styles.topBlock}>
          {topBlock === "example" ? (
            <Card style={styles.exampleCard} padded={false} testID="example-card">
              <View style={styles.exampleHeader}>
                <Badge label="Example chat" style={styles.exampleBadge} />
                <LinkButton
                  label="Try an example"
                  iconRight="arrow-right"
                  onPress={() => router.push("/sample")}
                  testID="try-sample-chip"
                />
              </View>
              <View style={styles.exampleChat}>
                <ChatBubble text="You've been acting different lately." variant="incoming" onCard />
                <ChatBubble text="Different in a good way or should I be worried? 😌" variant="pick" />
              </View>
            </Card>
          ) : null}

          {topBlock === "pickup" && recent ? (
            <Card testID="pickup-card">
              <SectionLabel>Picking up where you left off?</SectionLabel>
              <View style={styles.pickupRow}>
                <Avatar name={recent.nickname} id={recent.id} size={44} />
                <View style={styles.pickupTexts}>
                  <Text style={[styles.pickupName, { fontFamily: fontFor(recent.nickname, "bold") }]}>
                    {recent.nickname}
                  </Text>
                  {lastConversationLine(recent) ? (
                    <Text style={[styles.pickupLine, { fontFamily: fontFor(lastConversationLine(recent)) }]}>
                      {lastConversationLine(recent)}
                    </Text>
                  ) : null}
                </View>
              </View>
              <View style={[styles.pickupButtons, pickupStacked && styles.pickupButtonsStacked]}>
                <Button
                  label={continueWithLabel(recent.nickname)}
                  variant="tinted"
                  size="compact"
                  onPress={() => draft.selectPerson(recent.id)}
                  style={pickupStacked ? styles.pickupStackedButton : styles.pickupContinue}
                  testID="pickup-continue"
                />
                <Button
                  label="Someone new"
                  variant="secondary"
                  size="compact"
                  onPress={openPersonSheet}
                  style={pickupStacked ? styles.pickupStackedButton : styles.pickupNew}
                  testID="pickup-someone-new"
                />
              </View>
            </Card>
          ) : null}

          {topBlock === "chips" ? (
            <View testID="situation-section">
              <SectionLabel>Need a little inspiration?</SectionLabel>
              <View style={styles.chips}>
                {SITUATIONS.map((s) => (
                  <Chip
                    key={s}
                    label={s}
                    selected={draft.situation === s}
                    onPress={() => draft.setSituation(draft.situation === s ? null : s)}
                    testID={`situation-${s}`}
                  />
                ))}
                <Chip
                  label={IMPROVE_MY_TEXT}
                  onPress={() => router.push("/feature/glow_up_reply")}
                  testID={`situation-${IMPROVE_MY_TEXT}`}
                />
              </View>
            </View>
          ) : null}
        </View>
      )}

      {/* A flexible gap pins everything below it low. */}
      <View style={styles.gap} />

      {showPersonChip ? (
        <PersonContextChip
          name={draft.person?.nickname ?? null}
          personId={draft.person?.id}
          caption={personCaption}
          onPress={openPersonSheet}
          style={styles.personChip}
          testID="person-change"
        />
      ) : null}

      {/* Generation errors and photo access sit directly above the composer. */}
      {failure && draft.banner ? (
        <Banner
          variant="error"
          title={failure.title}
          body={failure.body}
          actions={[
            { label: "Try again", onPress: () => getReplies(draft.banner?.toneHint), testID: "banner-try-again" },
          ]}
          style={styles.banner}
          testID="generation-banner"
        />
      ) : null}
      {actions.photosDenied ? (
        <Banner
          variant="caution"
          title="Lovli can't see your photos"
          body="Allow photo access in your phone's settings, or paste the text."
          actions={[
            { label: "Open settings", onPress: () => Linking.openSettings().catch(() => {}) },
            {
              label: "Paste text",
              onPress: () => {
                actions.dismissPhotosDenied();
                actions.paste();
              },
            },
          ]}
          style={styles.banner}
          testID="photos-banner"
        />
      ) : null}

      <Composer
        value={draft.text}
        onChangeText={(t) => {
          draft.setText(t);
          if (draft.banner) draft.clearBanner();
        }}
        shots={draft.shots}
        quotes={draft.quotes}
        onUpload={() => {
          draft.clearShotProblem();
          actions.upload();
        }}
        onPaste={() => {
          draft.clearShotProblem();
          actions.paste();
        }}
        onRemoveShot={draft.removeShot}
        onReplaceShot={() => actions.upload()}
        onRetryShot={draft.retryShot}
        onCancelShot={draft.removeShot}
        onToggleQuote={draft.toggleQuote}
        onRemoveQuote={draft.removeQuote}
        banner={composerBanner}
        error={showInvalid ? INVALID_MESSAGE : null}
        locked={writing}
        onFocus={() => setBlurred(false)}
        onBlur={() => setBlurred(true)}
      />

      <View style={styles.sendRow}>
        <LanguageButton
          language={languageLabel(draft.language)}
          onPress={() => {
            Keyboard.dismiss();
            setLanguageSheetOpen(true);
          }}
          disabled={writing}
          testID="language-button"
        />
        <Button
          label="Get replies"
          iconRight="arrow-right"
          onPress={() => getReplies()}
          disabled={!valid || !online || uploading}
          loading={writing}
          loadingLabel="Writing"
          style={styles.getReplies}
          testID="generate-replies-button"
        />
      </View>

      {keyboardVisible ? null : (
        <Pressable
          onPress={() => router.push("/settings/privacy")}
          accessibilityRole="link"
          accessibilityLabel="What Lovli keeps, and what it doesn't"
          testID="privacy-line"
          {...privacyFocus.focusProps}
          style={({ pressed }) => [styles.privacy, pressed && styles.privacyPressed, privacyFocus.ringStyle]}
        >
          <Icon name="lock" size={15} color={colors.brand} />
          <Text maxFontSizeMultiplier={textScaleCap.control} style={styles.privacyText}>
            {"What Lovli keeps, and what it doesn't"}
          </Text>
        </Pressable>
      )}

      <PersonSheet
        visible={personSheetOpen}
        onClose={() => setPersonSheetOpen(false)}
        people={draft.people}
        selectedId={draft.personId}
        noOneSelected={draft.personDismissed}
        onSelect={draft.selectPerson}
        onNoOne={draft.selectNoOne}
        onSomeoneNew={() => {
          setPersonSheetOpen(false);
          router.push("/memory/add");
        }}
        notes={{ on: draft.chatNotes, onChange: draft.setChatNotes }}
      />
      <LanguageSheet
        visible={languageSheetOpen}
        onClose={() => setLanguageSheetOpen(false)}
        value={draft.language}
        onChange={draft.setLanguage}
      />
      <DailyLimitHost />
    </Screen>
  );
}

const styles = StyleSheet.create({
  // The Screen's own 16 gap is off: this screen sets every distance itself.
  content: { gap: 0, flexGrow: 1 },
  greeting: { paddingTop: 12 },
  h1: { ...textStyles.h1, color: colors.text },
  h1Compact: { ...textStyles.h2, color: colors.text },
  subline: { ...textStyles.bodySmall, color: colors.textSecondary, marginTop: 8 },
  topBlock: { marginTop: 20 },
  exampleCard: { padding: 14 },
  exampleHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    // The link is 44 high for the tap target. This keeps the header tight.
    marginVertical: -10,
    marginRight: -6,
  },
  exampleBadge: { alignSelf: "center" },
  exampleChat: { gap: 8, marginTop: 12 },
  pickupRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  pickupTexts: { flex: 1, minWidth: 0 },
  pickupName: { fontSize: 17, lineHeight: 22, color: colors.text },
  pickupLine: { fontSize: 14, lineHeight: 19.5, color: colors.textSecondary },
  pickupButtons: { flexDirection: "row", gap: 8, marginTop: 14 },
  pickupContinue: { flex: 1.4, paddingHorizontal: 10 },
  pickupNew: { flex: 1, paddingHorizontal: 10 },
  // A long name, a narrow phone or large text: one button per row.
  pickupButtonsStacked: { flexDirection: "column" },
  pickupStackedButton: { alignSelf: "stretch", paddingHorizontal: 10 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  gap: { flexGrow: 1, minHeight: 16 },
  personChip: { marginBottom: 10 },
  banner: { marginBottom: 10 },
  sendRow: { flexDirection: "row", gap: 8, marginTop: 12 },
  getReplies: { flex: 1 },
  privacy: {
    marginTop: 12,
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    alignSelf: "center",
    paddingHorizontal: 8,
    borderRadius: 12,
  },
  privacyPressed: { opacity: 0.7 },
  privacyText: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18, color: colors.brand },
});
