// One screen for all six tools (spec 5.9): the input, the Writing state and
// the result. Routes: `/decode`, and `/feature/<id>` for the other five.
//
// Input: the title bar, the intro, the person chip, the same composer as
// Reply home, the language button with the tool's own button, and the link
// to What Lovli keeps pinned at the bottom.
//
// The composer's content belongs to this screen (useDraftInput). It is kept
// while the screen is open, through a failure, a cancel and the limit sheet,
// and it never travels in a route param. The person and the language are the
// ones Reply home uses, so "Texting Aanya" means the same thing everywhere.
//
// Running. Decode and the four feature tools call their endpoint from here.
// Cancel aborts the HTTP request itself, a late answer is ignored, and no
// banner shows. "First message" has no endpoint of its own: it goes through
// the reply request with its own input and shows on Your replies.
//
// Back from the result returns to the input, as drawn. Back from the input
// leaves the tool.
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Keyboard, Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import * as Clipboard from "expo-clipboard";
import { usePreventRemove } from "@react-navigation/native";
import { useFocusEffect, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  FeatureResult,
  decodeSituation,
  getClientLocalDate,
  patchMemoryCard,
  runFeature,
} from "@/src/api/endpoints";
import { extractErrorMessage } from "@/src/api/client";
import { useAiConsentGate } from "@/src/hooks/useAiConsent";
import { Banner } from "@/src/components/Banner";
import { Button } from "@/src/components/Button";
import { Composer, ComposerBanner } from "@/src/components/Composer";
import { Icon } from "@/src/components/Icon";
import { LanguageButton } from "@/src/components/LanguageButton";
import { PersonContextChip } from "@/src/components/PersonChip";
import { Screen, useSidePadding } from "@/src/components/Screen";
import { TitleBar } from "@/src/components/TitleBar";
import { useFocusRing } from "@/src/components/focus";
import { DailyLimitHost } from "@/src/components/reply/DailyLimitHost";
import { LanguageSheet } from "@/src/components/reply/LanguageSheet";
import { PersonSheet } from "@/src/components/reply/PersonSheet";
import { WritingView } from "@/src/components/reply/WritingView";
import { ToolResultView } from "@/src/components/tools/ToolResultView";
import { ASK_PENDING_KEY } from "@/src/config/storage-keys";
import { languageLabel } from "@/src/constants/languages";
import { TOOLS, ToolId } from "@/src/constants/tools";
import { SLOW_AFTER_MS, useReplyDraft } from "@/src/context/ReplyDraftContext";
import { useToast } from "@/src/context/ToastContext";
import { useComposerActions } from "@/src/hooks/useComposerActions";
import { deleteShotFiles, useDraftInput } from "@/src/hooks/useDraftInput";
import { useKeyboardVisible } from "@/src/hooks/useKeyboardVisible";
import { useOnline } from "@/src/hooks/useOnline";
import { track } from "@/src/lib/analytics";
import { haptic } from "@/src/lib/haptics";
import { trackEvent } from "@/src/lib/memory-events";
import {
  BannerFailure,
  GENERATION_BANNERS,
  STAGE_MS,
  classifyGenerationError,
  remainingReplies,
  replyContextLine,
} from "@/src/utils/reply-logic";
import { storage } from "@/src/utils/storage";
import {
  FIRST_MESSAGE_SITUATION,
  ToolResultView as ResultView,
  askAboutRedFlag,
  decodeView,
  featureViewFor,
  resultActions,
  resultHeadings,
  savedToolMoment,
  toolInputHint,
  toolInputValid,
  toolRequest,
  toolStages,
} from "@/src/utils/tool-logic";
import { colors, fonts } from "@/src/theme";

type Phase = "input" | "writing" | "result";

type Outcome = {
  view: ResultView;
  /** Names this result: reply cards reset their edits when it changes. */
  setId: string;
  /** For the copy and edit events. Decode has none. */
  generationId: string | null;
  personId: string | null;
  /** Red flag check: what "Ask Lovli about this" starts the conversation with. */
  askText: string | null;
};

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const niceToday = () => new Date().toLocaleDateString("en-IN", { day: "numeric", month: "short" });

export const ToolScreen: React.FC<{ toolId: ToolId }> = ({ toolId }) => {
  const tool = TOOLS[toolId];
  const router = useRouter();
  const toast = useToast();
  const draft = useReplyDraft();
  const ensureConsent = useAiConsentGate();
  const input = useDraftInput();
  const side = useSidePadding();
  const insets = useSafeAreaInsets();
  const keyboardVisible = useKeyboardVisible();
  const online = useOnline();
  const privacyFocus = useFocusRing();
  // Test ids from before the redesign are kept where the element still exists.
  const idPrefix = tool.kind === "decode" ? "decode" : "feature";

  const [phase, setPhase] = useState<Phase>("input");
  const [banner, setBanner] = useState<BannerFailure | null>(null);
  const [slow, setSlow] = useState(false);
  const [stage, setStage] = useState(0);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [ranFor, setRanFor] = useState<{ personName: string | null; notesFor: string | null; languageLabel: string }>({
    personName: null,
    notesFor: null,
    languageLabel: languageLabel(draft.language),
  });
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  // The invalid message shows when the field loses focus, not on every keystroke.
  const [blurred, setBlurred] = useState(false);
  const [personSheetOpen, setPersonSheetOpen] = useState(false);
  const [languageSheetOpen, setLanguageSheetOpen] = useState(false);

  const requestRef = useRef<{ id: number; controller: AbortController } | null>(null);
  const requestSeq = useRef(0);

  const { refresh, refreshUsage, clearBanner } = draft;
  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh]),
  );

  // ---- Who it is about ----
  // The tools share Reply home's person, so "Texting Aanya" carries over.
  // First message is the exception: it is for someone new, so it starts with
  // nobody selected and keeps its own choice. Notes saved for the person on
  // Reply home must not leak into an opener for somebody else.
  const [ownPersonId, setOwnPersonId] = useState<string | null>(null);
  const [ownNoOne, setOwnNoOne] = useState(false);
  const ownPerson = ownPersonId ? draft.people.find((c) => c.id === ownPersonId) || null : null;
  const person = tool.kind === "replies" ? ownPerson : draft.person;
  const noOneSelected = tool.kind === "replies" ? ownNoOne : draft.personDismissed;
  const selectPerson = (id: string) => {
    if (tool.kind !== "replies") return draft.selectPerson(id);
    setOwnPersonId(id);
    setOwnNoOne(false);
  };
  const selectNoOne = () => {
    if (tool.kind !== "replies") return draft.selectNoOne();
    setOwnPersonId(null);
    setOwnNoOne(true);
  };

  const actions = useComposerActions({
    onImage: input.attachImage,
    onPasted: (text) => input.addQuote(text, tool.pasteIsMine ? "me" : "them"),
  });

  // ---- Leaving ----
  // The screenshot's cached files go with the screen, unless Reply home has
  // taken them over ("Write me a reply").
  const handedOver = useRef(false);
  const { shotRef } = input;
  const sendsReplies = tool.kind === "replies";
  useEffect(
    () => () => {
      requestRef.current?.controller.abort();
      requestRef.current = null;
      if (!handedOver.current) deleteShotFiles(shotRef.current);
      // A failed first message left its banner with the reply request.
      if (sendsReplies) clearBanner();
    },
    [clearBanner, sendsReplies, shotRef],
  );

  // ---- What can be sent ----
  const addedShots = input.shots.filter((s) => s.status === "added").length;
  const inputState = { typed: input.text, quotes: input.quotes, shotCount: addedShots };
  const valid = toolInputValid(toolId, inputState);
  const hint = toolInputHint(toolId, inputState, blurred);
  const uploading = input.shots.some((s) => s.status === "uploading");
  const replyWriting = sendsReplies && draft.status === "writing";
  const writing = phase === "writing" || replyWriting;
  const notesInUse = !!person && draft.notesPrefs.use_notes;

  // ---- Running: Decode and the four feature tools ----
  const cancel = useCallback(() => {
    const request = requestRef.current;
    if (!request) return;
    requestRef.current = null;
    request.controller.abort();
    setSlow(false);
    setPhase("input");
    // Whether a cancelled request counted is the server's call: read it.
    refreshUsage();
  }, [refreshUsage]);

  const runTool = () => {
    if (requestRef.current) return; // one request at a time
    const card = person;
    // "Use People notes when writing replies" off: no person is sent.
    const memoryId = card && draft.notesPrefs.use_notes ? card.id : null;
    const language = draft.language;
    const shot = input.shot;
    const body = toolRequest(toolId, { typed: input.text, quotes: input.quotes });

    const id = ++requestSeq.current;
    const controller = new AbortController();
    requestRef.current = { id, controller };
    setPhase("writing");
    setStage(0);
    setSlow(false);
    setBanner(null);
    setSaved(false);
    setRanFor({
      personName: card?.nickname ?? null,
      notesFor: memoryId ? card?.nickname ?? null : null,
      languageLabel: languageLabel(language),
    });
    const slowTimer = setTimeout(() => {
      if (requestRef.current?.id === id) setSlow(true);
    }, SLOW_AFTER_MS);
    const started = Date.now();
    const stillMine = () => requestRef.current?.id === id;

    (async () => {
      try {
        const common = { ...body, memory_card_id: memoryId, language, image: shot?.upload ?? null };
        let next: Outcome;
        if (tool.kind === "decode") {
          const data = await decodeSituation(common, { signal: controller.signal });
          next = {
            view: decodeView(data, card?.nickname),
            setId: `decode-${id}`,
            generationId: null,
            personId: card?.id ?? null,
            askText: null,
          };
        } else {
          const data: FeatureResult = await runFeature({ feature_id: toolId, ...common }, { signal: controller.signal });
          next = {
            view: featureViewFor(toolId, data),
            setId: data.generation_id || `${toolId}-${id}`,
            generationId: data.generation_id || null,
            personId: card?.id ?? null,
            askText: tool.askLovli ? askAboutRedFlag(data) : null,
          };
        }
        // Long enough to read the first status label.
        const wait = STAGE_MS - (Date.now() - started);
        if (wait > 0) await sleep(wait);
        if (!stillMine()) return; // cancelled meanwhile: a late answer is ignored

        if (tool.kind === "decode") track("decode_run");
        else track("feature_run", { feature_id: toolId });
        setOutcome(next);
        setPhase("result");
        refreshUsage();
      } catch (err) {
        if (!stillMine()) return; // cancelled: no banner
        const kind = classifyGenerationError(err);
        if (kind === "cancelled") return;
        if (kind === "limit") {
          draft.openLimit();
          refreshUsage();
        } else if (kind === "too_large") {
          const current = shotRef.current;
          if (current) input.setShot({ ...current, status: "failed" });
        } else {
          setBanner(kind);
          // After a timeout or a dropped connection the count is read, never assumed.
          if (kind === "timeout" || kind === "network") refreshUsage();
        }
        setPhase("input");
      } finally {
        clearTimeout(slowTimer);
        if (stillMine()) {
          requestRef.current = null;
          setSlow(false);
        }
      }
    })();
  };

  // ---- Running: First message, through the reply request ----
  const runFirstMessage = () => {
    draft.generate(null, {
      input: {
        text: input.text,
        quotes: input.quotes,
        shot: input.shot,
        situation: FIRST_MESSAGE_SITUATION,
        personId: person?.id ?? null,
        // Nothing is added to anyone's notes from here.
        chatNotes: false,
        language: draft.language,
        stages: toolStages(toolId),
      },
      onSettled: (result) => {
        if (result === "sent") {
          // The replies are on screen and this input is used up. The reply
          // request keeps the screenshot for "Regenerate" and deletes it
          // when the replies are closed, so the file is let go of here.
          shotRef.current = null;
          input.setShot(null);
          input.setText("");
          input.setQuotes([]);
          input.setShotProblem(null);
        } else if (result === "too_large") {
          const current = shotRef.current;
          if (current) input.setShot({ ...current, status: "failed" });
        }
      },
    });
    router.push("/replies");
  };

  const run = async () => {
    if (!valid || !online || uploading || writing) return;
    Keyboard.dismiss();
    // Free plan with nothing left: the sheet, with the input still here.
    if (draft.usageReady && remainingReplies(draft.usage) <= 0) {
      draft.openLimit();
      return;
    }
    // No yes on record yet: the consent screen, and nothing is sent without one.
    if (!(await ensureConsent())) return;
    if (sendsReplies) runFirstMessage();
    else runTool();
  };

  // The status steps through the stages and holds on the last one.
  const stages = toolStages(toolId, ranFor.notesFor);
  useEffect(() => {
    if (phase !== "writing") return;
    const timer = setInterval(() => setStage((s) => Math.min(s + 1, stages.length - 1)), STAGE_MS * 2);
    return () => clearInterval(timer);
  }, [phase, stages.length]);

  // ---- Back ----
  // From the result, back returns to the input. While writing, it cancels.
  // A handoff that leaves the screen on purpose sets `exit` first.
  const [exit, setExit] = useState<(() => void) | null>(null);
  usePreventRemove(phase !== "input" && !exit, () => {
    if (phase === "writing") cancel();
    else setPhase("input");
  });
  useEffect(() => {
    if (exit) exit();
  }, [exit]);
  const leave = (go: () => void) => setExit(() => go);

  // ---- The result's buttons ----
  const resultPerson = outcome?.personId ? draft.people.find((c) => c.id === outcome.personId) || null : null;

  const writeMeAReply = () => {
    // Reply home gets the same chat and person. The screenshot goes with it.
    handedOver.current = true;
    draft.seedDraft({
      text: input.text,
      quotes: input.quotes,
      shot: input.shot,
      personId: outcome?.personId ?? null,
    });
    leave(() => router.dismissTo("/(tabs)/reply"));
  };

  const askLovli = async () => {
    if (!outcome?.askText) return;
    await storage.setItem(ASK_PENDING_KEY, JSON.stringify({ text: outcome.askText, personId: outcome.personId }));
    leave(() => router.dismissTo("/(tabs)/ask-lovli"));
  };

  const save = async () => {
    if (!outcome || !resultPerson || saved || saving) return;
    setSaving(true);
    try {
      await patchMemoryCard(resultPerson.id, {
        timeline: [
          ...(resultPerson.timeline || []),
          savedToolMoment(toolId, outcome.view.headline, niceToday(), getClientLocalDate()),
        ],
      });
      setSaved(true);
      haptic.success();
      toast.success(`Saved to ${resultPerson.nickname}'s notes`);
      refresh();
    } catch (err) {
      toast.error(extractErrorMessage(err, "Could not save that."));
    } finally {
      setSaving(false);
    }
  };

  const onCopy = async (text: string, index: number) => {
    try {
      await Clipboard.setStringAsync(text);
      haptic.success();
      toast.success("Copied. Go send it.");
      // A copied reply teaches Lovli how the user writes, as on Your replies.
      if (outcome?.generationId) {
        trackEvent(
          "reply_copied",
          { generation_id: outcome.generationId, index, text, surface: `feature:${toolId}` },
          outcome.personId,
        );
      }
    } catch {
      toast.error("Could not copy.");
    }
  };

  const onEditCommitted = (index: number, original: string, edited: string) => {
    if (!outcome?.generationId || original === edited) return;
    trackEvent(
      "reply_edited",
      {
        generation_id: outcome.generationId,
        variant_index: index,
        generated_text: original,
        edited_text: edited,
        surface: `feature:${toolId}`,
      },
      outcome.personId,
    );
  };

  // ---- Writing ----
  if (phase === "writing") {
    return (
      <Screen scroll={false} padding="none" contentStyle={styles.screen} testID={`${idPrefix}-page`}>
        <TitleBar
          title={tool.title}
          showBack={false}
          rightLink={{ label: "Cancel", onPress: cancel, testID: "writing-cancel" }}
        />
        <View style={[styles.flex, { paddingHorizontal: side }]}>
          <WritingView
            status={stages[Math.min(stage, stages.length - 1)]}
            forLine={replyContextLine(ranFor)}
            slow={slow}
            onKeepWaiting={() => setSlow(false)}
            onCancel={cancel}
          />
        </View>
      </Screen>
    );
  }

  // ---- Result ----
  if (phase === "result" && outcome) {
    const offers = resultActions(toolId, outcome.view, !!resultPerson);
    const primary = offers.writeReply
      ? { label: "Write me a reply", onPress: writeMeAReply, testID: "tool-write-reply" }
      : offers.askLovli && outcome.askText
        ? { label: "Ask Lovli about this", onPress: askLovli, testID: `${idPrefix}-ask-lovli` }
        : null;
    return (
      <Screen scroll={false} padding="none" contentStyle={styles.screen} testID={`${idPrefix}-page`}>
        <TitleBar title={tool.title} onBack={() => setPhase("input")} backTestID={`${idPrefix}-back-button`} />
        <ScrollView
          style={styles.flex}
          contentContainerStyle={[
            styles.resultBody,
            { paddingHorizontal: side, paddingBottom: Math.max(insets.bottom, 16) },
          ]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <ToolResultView
            view={outcome.view}
            setId={outcome.setId}
            repliesFirst={tool.repliesFirst}
            headings={resultHeadings(toolId)}
            onCopy={onCopy}
            onEditCommitted={onEditCommitted}
            primary={primary}
            save={
              offers.save && resultPerson
                ? {
                    label: `Save to ${resultPerson.nickname}'s notes`,
                    done: saved,
                    onPress: save,
                    testID: `${idPrefix}-save-memory`,
                  }
                : null
            }
            cardTestID={tool.kind === "decode" ? "decode-vibe-card" : "feature-verdict-card"}
          />
        </ScrollView>
      </Screen>
    );
  }

  // ---- Input ----
  const openPersonSheet = () => {
    Keyboard.dismiss();
    setPersonSheetOpen(true);
  };

  // Messages inside the composer (6.1 and 6.2), as on Reply home.
  let composerBanner: ComposerBanner | null = null;
  if (input.shotProblem === "unsupported") {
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

  // A failed first message reports through the reply request, like Reply home.
  const failed = sendsReplies ? draft.banner?.kind ?? null : banner;
  const failure = failed ? GENERATION_BANNERS[failed] : null;
  const clearFailure = () => {
    if (sendsReplies) clearBanner();
    else setBanner(null);
  };

  return (
    <Screen
      scroll={false}
      padding="none"
      // The title bar stays put and the rest scrolls under it. With the
      // keyboard up, the content runs right down to it.
      contentStyle={{ ...styles.screen, paddingBottom: keyboardVisible ? 0 : Math.max(insets.bottom, 16) }}
      testID={`${idPrefix}-page`}
    >
      <TitleBar title={tool.title} backTestID={`${idPrefix}-back-button`} />
      <ScrollView
        style={styles.flex}
        contentContainerStyle={[styles.inputBody, { paddingHorizontal: side }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.intro} testID="tool-intro">
          {tool.intro}
        </Text>

        <View style={styles.block}>
          {draft.people.length > 0 || person ? (
            <PersonContextChip
              name={person?.nickname ?? null}
              personId={person?.id}
              caption={
                notesInUse && person ? `Using what you saved about ${person.nickname}` : "Not using anyone's notes"
              }
              onPress={openPersonSheet}
              style={styles.personChip}
              testID="person-change"
            />
          ) : null}

          {/* Errors and photo access sit directly above the composer. */}
          {failure ? (
            <Banner
              variant="error"
              title={failure.title}
              body={failure.body}
              actions={[{ label: "Try again", onPress: run, testID: "banner-try-again" }]}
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
            value={input.text}
            onChangeText={(text) => {
              input.setText(text);
              if (failed) clearFailure();
            }}
            placeholder={tool.placeholder ?? undefined}
            minTextHeight={72}
            shots={input.shots}
            quotes={input.quotes}
            onUpload={() => {
              input.setShotProblem(null);
              actions.upload();
            }}
            onPaste={() => {
              input.setShotProblem(null);
              actions.paste();
            }}
            onRemoveShot={input.removeShot}
            onReplaceShot={() => actions.upload()}
            onRetryShot={input.retryShot}
            onCancelShot={input.removeShot}
            onToggleQuote={input.toggleQuote}
            onRemoveQuote={input.removeQuote}
            banner={composerBanner}
            error={hint}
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
              label={tool.button}
              iconRight="arrow-right"
              onPress={run}
              disabled={!valid || !online || uploading}
              loading={writing}
              loadingLabel="Writing"
              style={styles.runButton}
              testID={`${idPrefix}-run-button`}
            />
          </View>
        </View>

        {/* A flexible gap pins the link to the bottom. */}
        <View style={styles.gap} />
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
            <Text style={styles.privacyText}>{"What Lovli keeps, and what it doesn't"}</Text>
          </Pressable>
        )}
      </ScrollView>

      <PersonSheet
        visible={personSheetOpen}
        onClose={() => setPersonSheetOpen(false)}
        people={draft.people}
        selectedId={person?.id ?? null}
        noOneSelected={noOneSelected}
        onSelect={selectPerson}
        onNoOne={selectNoOne}
        onSomeoneNew={() => {
          setPersonSheetOpen(false);
          router.push("/memory/add");
        }}
        // Tools add nothing to anyone's notes, so there is no notes switch.
        notes={null}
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
};

const styles = StyleSheet.create({
  screen: { gap: 0, maxWidth: undefined },
  flex: { flex: 1, width: "100%", maxWidth: 480, alignSelf: "center" },
  inputBody: { flexGrow: 1, paddingBottom: 4 },
  resultBody: { flexGrow: 1, paddingTop: 4 },
  intro: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 22.5, color: colors.textSecondary },
  block: { marginTop: 20 },
  personChip: { marginBottom: 10 },
  banner: { marginBottom: 10 },
  sendRow: { flexDirection: "row", gap: 8, marginTop: 12 },
  runButton: { flex: 1 },
  gap: { flexGrow: 1, minHeight: 12 },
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
