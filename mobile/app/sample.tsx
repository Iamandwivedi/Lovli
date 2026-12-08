// The example flow: "Try an example" on Reply home. The sample chat runs
// through the same Writing and Your replies layouts as a real one, with a
// cached result: no network, no allowance used, nothing saved. It also
// opens before sign in, from a link.
import React, { useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import * as Clipboard from "expo-clipboard";
import { useRouter } from "expo-router";
import { Badge } from "@/src/components/Badge";
import { Button } from "@/src/components/Button";
import { Screen, useSidePadding } from "@/src/components/Screen";
import { TitleBar } from "@/src/components/TitleBar";
import { RepliesView } from "@/src/components/reply/RepliesView";
import { WritingView } from "@/src/components/reply/WritingView";
import { SAMPLE_MESSAGES, SAMPLE_PERSON, SAMPLE_RESULT } from "@/src/constants/sample-result";
import { useAuth } from "@/src/context/AuthContext";
import { useToast } from "@/src/context/ToastContext";
import { track } from "@/src/lib/analytics";
import { haptic } from "@/src/lib/haptics";
import {
  STAGE_MS,
  buildGenerationStages,
  replyContextLine,
  replyingToQuote,
  safeInsight,
} from "@/src/utils/reply-logic";
import { colors, fonts } from "@/src/theme";

const STAGES = buildGenerationStages(SAMPLE_PERSON);

// The sample chat as pasted blocks, so the context line is built the same way
// as for a real chat.
const SAMPLE_QUOTE = replyingToQuote(
  SAMPLE_MESSAGES.map((m) => ({ text: m.text, speaker: m.side })),
);

export default function SampleScreen() {
  const router = useRouter();
  const toast = useToast();
  const { isAuthed } = useAuth();
  const side = useSidePadding();
  const [phase, setPhase] = useState<"writing" | "replies">("writing");
  const [stage, setStage] = useState(0);

  useEffect(() => {
    track("sample_flow_viewed");
  }, []);

  // The same pace as a real request. The cached result lands once the last
  // status has been readable for a moment.
  useEffect(() => {
    if (phase !== "writing") return;
    const tick = setInterval(() => setStage((s) => Math.min(s + 1, STAGES.length - 1)), STAGE_MS);
    const done = setTimeout(() => setPhase("replies"), STAGE_MS * STAGES.length + 300);
    return () => {
      clearInterval(tick);
      clearTimeout(done);
    };
  }, [phase]);

  const leave = () => (router.canGoBack() ? router.back() : router.replace("/"));
  const finish = () => (isAuthed ? leave() : router.push("/login"));

  const onCopy = async (text: string) => {
    try {
      await Clipboard.setStringAsync(text);
      haptic.success();
      toast.success("Copied. Go send it.");
    } catch {
      toast.error("Could not copy.");
    }
  };

  return (
    <Screen scroll={false} padding="none" contentStyle={styles.screen} testID="sample-page">
      {phase === "writing" ? (
        <>
          <TitleBar
            title="Writing your replies"
            showBack={false}
            rightLink={{ label: "Cancel", onPress: leave, testID: "sample-back" }}
          />
          <View style={[styles.flex, { paddingHorizontal: side }]}>
            <WritingView status={STAGES[stage]} forLine={replyContextLine({ personName: SAMPLE_PERSON })} />
          </View>
        </>
      ) : (
        <>
          <TitleBar title="Your replies" onBack={leave} backTestID="sample-back" />
          <ScrollView
            style={styles.flex}
            contentContainerStyle={[styles.body, { paddingHorizontal: side }]}
            showsVerticalScrollIndicator={false}
          >
            <RepliesView
              setId={SAMPLE_RESULT.generation_id}
              replies={SAMPLE_RESULT.replies}
              labels={SAMPLE_RESULT.reply_labels}
              insight={safeInsight(SAMPLE_RESULT.insight)}
              header={<Badge label="Example chat" style={styles.badge} />}
              contextLine={replyContextLine({ personName: SAMPLE_PERSON, quote: SAMPLE_QUOTE })}
              onCopy={onCopy}
              footer={
                <View style={styles.footer}>
                  <Text style={styles.honesty}>
                    {"That's a sample. Yours will be about your chat. And I might be wrong, you know them better."}
                  </Text>
                  <Button
                    label={isAuthed ? "Now read mine" : "Let's go, read my chat"}
                    onPress={finish}
                    testID="sample-cta"
                  />
                </View>
              }
            />
          </ScrollView>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: { gap: 0, maxWidth: undefined },
  flex: { flex: 1, width: "100%", maxWidth: 480, alignSelf: "center" },
  body: { paddingBottom: 24 },
  badge: { alignSelf: "flex-start", marginBottom: 10 },
  footer: { marginTop: 20, gap: 16 },
  honesty: {
    fontFamily: fonts.regular,
    fontSize: 13,
    lineHeight: 19.5,
    color: colors.textSecondary,
    textAlign: "center",
    paddingHorizontal: 12,
  },
});
