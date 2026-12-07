// /replies: pushed from Reply home with no tab bar (spec 5.4 and 5.5).
// While the request runs it is "Writing your replies", with Cancel. When the
// replies arrive it becomes "Your replies".
//
// The request and its result live in ReplyDraftContext. This screen only
// draws them. If the first request fails or is cancelled there is nothing to
// show, so it goes back to Reply home, where the input is still in the
// composer. A failed change to replies that are already on screen keeps them
// here and shows the banner above them.
import React, { useCallback, useEffect, useRef, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import * as Clipboard from "expo-clipboard";
import { useFocusEffect, useNavigation, useRouter } from "expo-router";
import { getClientLocalDate, patchMemoryCard, postFeedback } from "@/src/api/endpoints";
import { extractErrorMessage } from "@/src/api/client";
import { Banner } from "@/src/components/Banner";
import { Screen, useSidePadding } from "@/src/components/Screen";
import { TitleBar } from "@/src/components/TitleBar";
import { DailyLimitSheet } from "@/src/components/reply/DailyLimitSheet";
import { RepliesView } from "@/src/components/reply/RepliesView";
import { WritingView } from "@/src/components/reply/WritingView";
import { ASK_PENDING_KEY } from "@/src/config/storage-keys";
import { useReplyDraft } from "@/src/context/ReplyDraftContext";
import { useToast } from "@/src/context/ToastContext";
import { track } from "@/src/lib/analytics";
import { haptic } from "@/src/lib/haptics";
import { trackEvent } from "@/src/lib/memory-events";
import {
  GENERATION_BANNERS,
  SENT_REPLY_TITLE,
  STAGE_MS,
  allowanceLabel,
  buildGenerationStages,
  pickIndex,
  remainingReplies,
  replyContextLine,
  replyToneLabel,
  safeInsight,
} from "@/src/utils/reply-logic";
import { storage } from "@/src/utils/storage";

const niceToday = () => new Date().toLocaleDateString("en-IN", { day: "numeric", month: "short" });

export default function RepliesScreen() {
  const router = useRouter();
  const navigation = useNavigation();
  const toast = useToast();
  const draft = useReplyDraft();
  const side = useSidePadding();
  const { status, result, meta, writingFor } = draft;

  const [focused, setFocused] = useState(false);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );

  // Nothing to draw: the first request failed or was cancelled, or the route
  // was opened cold. Reply home has the input, and the banner if there is one.
  const leftRef = useRef(false);
  useEffect(() => {
    if (status !== "idle" || result || leftRef.current) return;
    leftRef.current = true;
    if (router.canGoBack()) router.back();
    else router.replace("/(tabs)/reply");
  }, [result, router, status]);

  // Leaving by any route (the back button, a swipe, the hardware back key)
  // cancels a running request and closes the replies.
  const leaveRef = useRef({ cancel: draft.cancel, dismissResult: draft.dismissResult });
  leaveRef.current = { cancel: draft.cancel, dismissResult: draft.dismissResult };
  useEffect(
    () =>
      navigation.addListener("beforeRemove", () => {
        leaveRef.current.cancel();
        leaveRef.current.dismissResult();
      }),
    [navigation],
  );

  // The status steps through the stages and holds on the last one.
  const stages = buildGenerationStages(writingFor.personName);
  const [stage, setStage] = useState(0);
  useEffect(() => {
    if (status !== "writing") return;
    setStage(0);
    const timer = setInterval(() => setStage((s) => Math.min(s + 1, stages.length - 1)), STAGE_MS * 2);
    return () => clearInterval(timer);
  }, [stages.length, status]);

  const [saved, setSaved] = useState(false);
  useEffect(() => setSaved(false), [result?.generation_id]);

  if (status === "writing" || !result) {
    return (
      <Screen scroll={false} padding="none" contentStyle={styles.screen} testID="replies-page">
        <TitleBar
          title="Writing your replies"
          showBack={false}
          rightLink={{ label: "Cancel", onPress: draft.cancel, testID: "writing-cancel" }}
        />
        <View style={[styles.flex, { paddingHorizontal: side }]}>
          {status === "writing" ? (
            <WritingView
              status={stages[stage]}
              forLine={replyContextLine(writingFor)}
              slow={draft.slow}
              onKeepWaiting={draft.keepWaiting}
              onCancel={draft.cancel}
            />
          ) : null}
        </View>
      </Screen>
    );
  }

  const personId = meta?.personId ?? null;
  const person = personId ? draft.people.find((c) => c.id === personId) || null : null;
  const pick = pickIndex(result.replies);
  const outOfReplies = draft.usageReady && remainingReplies(draft.usage) <= 0;
  const failure = draft.banner ? GENERATION_BANNERS[draft.banner.kind] : null;

  // A change (a tone chip or regenerate) uses one reply, like the first set.
  const change = (toneHint: string | null) => {
    if (outOfReplies) {
      draft.openLimit();
      return;
    }
    draft.generate(toneHint);
  };

  const onCopy = async (text: string, index: number) => {
    try {
      await Clipboard.setStringAsync(text);
      haptic.success();
      draft.setLastCopied(text);
      toast.success("Copied. Go send it.");
      track("reply_copied", { index });
      if (result.generation_id) {
        trackEvent(
          "reply_copied",
          {
            generation_id: result.generation_id,
            index,
            text,
            label: (result.reply_labels?.[index] || "").trim(),
            surface: "reply",
          },
          personId,
        );
        postFeedback(result.generation_id, index).catch(() => {});
      }
    } catch {
      toast.error("Could not copy.");
    }
  };

  // What the user changes before sending is the best signal of their style.
  const onEditCommitted = (index: number, original: string, edited: string) => {
    if (!result.generation_id || original === edited) return;
    trackEvent(
      "reply_edited",
      {
        generation_id: result.generation_id,
        variant_index: index,
        generated_text: original,
        edited_text: edited,
        surface: "reply",
      },
      personId,
    );
  };

  const onTone = (tone: string) => {
    if (!outOfReplies) {
      trackEvent("tone_selected", { tone, generation_id: result.generation_id, surface: "reply" }, personId);
    }
    change(tone);
  };

  // Saves the reply the user copied, or the pick when nothing was copied.
  const onSave = async () => {
    if (!person || saved) return;
    try {
      await patchMemoryCard(person.id, {
        timeline: [
          ...(person.timeline || []),
          {
            title: SENT_REPLY_TITLE,
            date_label: niceToday(),
            date: getClientLocalDate(),
            detail: draft.lastCopied || result.replies[pick],
            upcoming: false,
          },
        ],
      });
      setSaved(true);
      haptic.success();
      toast.success(`Saved to ${person.nickname}'s notes`);
      draft.refresh();
    } catch (err) {
      toast.error(extractErrorMessage(err, "Could not save that."));
    }
  };

  const onAskLovli = async () => {
    const insight = safeInsight(result.insight);
    const lead = insight ? `${insight.whats_going_on} ` : "";
    const suggested = draft.lastCopied || result.replies[pick] || "";
    const text =
      `Lovli, about this chat. ${lead}You suggested: "${suggested}". ` +
      "What should I keep in mind before I send?";
    await storage.setItem(ASK_PENDING_KEY, JSON.stringify({ text, personId }));
    router.dismissTo("/(tabs)/ask-lovli");
  };

  const paid = draft.usage.plan === "pro";

  return (
    <Screen scroll={false} padding="none" contentStyle={styles.screen} testID="replies-page">
      <TitleBar
        title="Your replies"
        backTestID="reply-back-button"
        rightMeta={paid ? undefined : allowanceLabel(draft.usage)}
      />
      <ScrollView
        style={styles.flex}
        contentContainerStyle={[styles.body, { paddingHorizontal: side }]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <RepliesView
          setId={result.generation_id}
          replies={result.replies}
          labels={result.reply_labels}
          insight={safeInsight(result.insight)}
          contextLine={replyContextLine({
            personName: meta?.personName,
            languageLabel: meta?.languageLabel,
            quote: meta?.quote,
          })}
          header={
            failure && draft.banner ? (
              <Banner
                variant="error"
                title={failure.title}
                body={failure.bodyOnReplies}
                actions={[
                  {
                    label: "Try again",
                    onPress: () => change(draft.banner?.toneHint ?? null),
                    testID: "banner-try-again",
                  },
                ]}
                style={styles.banner}
                testID="generation-banner"
              />
            ) : null
          }
          onCopy={onCopy}
          onEditCommitted={onEditCommitted}
          onRegenerate={() => change(null)}
          onTone={onTone}
          showChangeCost={!paid}
          actions={[
            ...(person
              ? [
                  {
                    icon: saved ? ("check" as const) : ("bookmark" as const),
                    label: `Save this to ${person.nickname}'s notes`,
                    onPress: onSave,
                    disabled: saved,
                    testID: "action-save-memory",
                  },
                ]
              : []),
            {
              icon: "message-dots" as const,
              label: "Ask Lovli about this chat",
              onPress: onAskLovli,
              testID: "action-ask-lovli",
            },
          ]}
        />
      </ScrollView>

      <DailyLimitSheet
        visible={focused && draft.limitOpen}
        limit={draft.usage.daily_limit}
        onClose={draft.closeLimit}
        onSeePremium={() => {
          draft.closeLimit();
          router.push({ pathname: "/paywall", params: { source: "limit" } });
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: { gap: 0, maxWidth: undefined },
  flex: { flex: 1, width: "100%", maxWidth: 480, alignSelf: "center" },
  body: { paddingBottom: 24 },
  banner: { marginBottom: 12 },
});
