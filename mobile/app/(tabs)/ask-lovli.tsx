// Ask Lovli home (spec 5.7). Top to bottom: the heading with the button to
// past conversations, Lovli's greeting, four starting points, a flexible gap,
// the pill that says whose notes the next conversation uses, and the input.
// All of it sits above the floating bottom navigation.
//
// Nothing is answered on this screen. A starting point or a typed message
// starts a new conversation in AskContext and pushes /ask/chat, where the
// answer arrives.
//
// "Ask Lovli about this" from Your replies and the tool screens hands its
// text over through ASK_PENDING_KEY. This screen picks it up when it comes
// into focus and starts a conversation with it, as the old thread did.
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Keyboard, Pressable, StyleSheet, Text, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { AskInput } from "@/src/components/ask/AskInput";
import { useAiConsentGate } from "@/src/hooks/useAiConsent";
import { getAiConsentState } from "@/src/lib/ai-consent-state";
import { canSendToModel } from "@/src/utils/consent-logic";
import { Banner } from "@/src/components/Banner";
import { Icon } from "@/src/components/Icon";
import { IconButton } from "@/src/components/IconButton";
import { LovliAvatar } from "@/src/components/LovliAvatar";
import { PersonContextChip } from "@/src/components/PersonChip";
import { Screen } from "@/src/components/Screen";
import { SectionLabel } from "@/src/components/SectionLabel";
import { useFocusRing } from "@/src/components/focus";
import { DailyLimitHost } from "@/src/components/reply/DailyLimitHost";
import { PersonSheet } from "@/src/components/reply/PersonSheet";
import { ASK_PENDING_KEY } from "@/src/config/storage-keys";
import { useAsk } from "@/src/context/AskContext";
import { useAuth } from "@/src/context/AuthContext";
import { useReplyDraft } from "@/src/context/ReplyDraftContext";
import { useKeyboardVisible } from "@/src/hooks/useKeyboardVisible";
import { useOnline } from "@/src/hooks/useOnline";
import { remainingReplies } from "@/src/utils/reply-logic";
import { storage } from "@/src/utils/storage";
import { colors, fontFor, fonts, radius, textScaleCap, textStyles } from "@/src/theme";

const STARTERS = [
  "Why has the conversation suddenly changed?",
  "How do I ask them out naturally?",
  "Am I overthinking this?",
  "Should I give them some space?",
] as const;

const StarterRow: React.FC<{ label: string; disabled: boolean; onPress: () => void }> = ({
  label,
  disabled,
  onPress,
}) => {
  const { focusProps, ringStyle } = useFocusRing();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      testID={`starter-${label}`}
      {...focusProps}
      style={({ pressed }) => [styles.starter, pressed && styles.starterPressed, ringStyle]}
    >
      <Text style={[styles.starterText, disabled && { color: colors.disabledText }]}>{label}</Text>
      <Icon name="arrow-right" size={16} color={disabled ? colors.disabledText : colors.textSecondary} />
    </Pressable>
  );
};

export default function AskLovliScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const ask = useAsk();
  const draft = useReplyDraft();
  const ensureConsent = useAiConsentGate();
  const keyboardVisible = useKeyboardVisible();
  const online = useOnline();

  const [input, setInput] = useState("");
  const [personSheetOpen, setPersonSheetOpen] = useState(false);

  // The people list and the day's allowance, fresh each time the tab opens.
  const { refresh } = draft;
  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh]),
  );

  const firstName = (user?.name || "").trim().split(/\s+/)[0] || null;
  // A person deleted since they were chosen counts as nobody.
  const person = ask.homePersonId ? draft.people.find((p) => p.id === ask.homePersonId) || null : null;
  const blocked = ask.busy || !online;

  const begin = async (raw: string): Promise<boolean> => {
    const text = raw.trim();
    if (!text || blocked) return false;
    Keyboard.dismiss();
    // Free plan with nothing left today: the sheet, and the text stays here.
    if (draft.usageReady && remainingReplies(draft.usage) <= 0) {
      draft.openLimit();
      return false;
    }
    // No yes on record yet: the consent screen, and the text stays here.
    if (!(await ensureConsent())) return false;
    if (!ask.start(text, person?.id ?? null)) return false;
    router.push("/ask/chat");
    return true;
  };

  // ---- The handoff from "Ask Lovli about this" ----
  // The focus callback must not depend on `ask`, which is a new object on
  // every change: two runs could then read the same pending text.
  const askRef = useRef(ask);
  useEffect(() => {
    askRef.current = ask;
  });
  const consuming = useRef(false);
  const ready = ask.ready;
  useFocusEffect(
    useCallback(() => {
      if (!ready || consuming.current) return;
      consuming.current = true;
      (async () => {
        try {
          const raw = await storage.getItem<string>(ASK_PENDING_KEY, "");
          if (!raw) return;
          await storage.removeItem(ASK_PENDING_KEY);
          const pending = JSON.parse(raw);
          const text = typeof pending?.text === "string" ? pending.text : "";
          if (!text.trim()) return;
          const personId = typeof pending?.personId === "string" ? pending.personId : null;
          // Without a yes on record the handed over text waits in the field,
          // and sending it asks first.
          if (canSendToModel(getAiConsentState().value) && askRef.current.start(text, personId)) {
            router.push("/ask/chat");
          } else {
            // Lovli is still answering somewhere else. Keep the text here.
            askRef.current.setHomePerson(personId);
            setInput(text);
          }
        } catch {
          // A malformed handoff is dropped.
        } finally {
          consuming.current = false;
        }
      })();
    }, [ready, router]),
  );

  const openPersonSheet = () => {
    Keyboard.dismiss();
    setPersonSheetOpen(true);
  };

  const greeting = `${firstName ? `Hey ${firstName}.` : "Hey there."} What's on your mind? No judgement, promise.`;

  return (
    <Screen testID="ask-lovli-page" bottomTabSpacing contentStyle={styles.content}>
      <View style={styles.header}>
        <View style={styles.headerTexts}>
          <Text maxFontSizeMultiplier={textScaleCap.heading} style={styles.h1} accessibilityRole="header">
            Ask Lovli
          </Text>
          {keyboardVisible ? null : <Text style={styles.subline}>Help me with my situation.</Text>}
        </View>
        <IconButton
          icon="history"
          accessibilityLabel="Past conversations"
          onPress={() => {
            Keyboard.dismiss();
            router.push("/ask/history");
          }}
          testID="ask-history-button"
        />
      </View>

      <View style={styles.greeting}>
        <LovliAvatar size={32} />
        <Text style={[styles.greetingText, { fontFamily: fontFor(greeting) }]} testID="ask-greeting">
          {greeting}
        </Text>
      </View>

      {/* The starting points give way to the keyboard, so the input stays in view. */}
      {keyboardVisible ? null : (
        <View style={styles.starters} testID="ask-starters">
          <SectionLabel>Need a starting point?</SectionLabel>
          <View style={styles.starterList}>
            {STARTERS.map((s) => (
              <StarterRow key={s} label={s} disabled={blocked} onPress={() => begin(s)} />
            ))}
          </View>
        </View>
      )}

      {/* A flexible gap pins everything below it low. */}
      <View style={styles.gap} />

      {person ? (
        <View style={styles.pillRow}>
          <PersonContextChip
            name={person.nickname}
            personId={person.id}
            lead="About"
            compact
            onPress={openPersonSheet}
            style={styles.pill}
            testID="ask-person-change"
          />
          <IconButton
            icon="x"
            color={colors.textSecondary}
            accessibilityLabel={`Stop using ${person.nickname}'s notes`}
            onPress={() => ask.setHomePerson(null)}
            testID="ask-person-clear"
          />
        </View>
      ) : draft.people.length > 0 ? (
        <View style={styles.pillRow}>
          <PersonContextChip
            name={null}
            compact
            onPress={openPersonSheet}
            style={styles.pill}
            testID="ask-person-change"
          />
        </View>
      ) : null}

      {online ? null : (
        <Banner
          variant="caution"
          title="You're offline"
          body="I'll be ready when you're back."
          style={styles.banner}
          testID="ask-offline-banner"
        />
      )}

      <AskInput
        value={input}
        onChangeText={setInput}
        onSend={async () => {
          if (await begin(input)) setInput("");
        }}
        placeholder="Tell me what's happening..."
        busy={ask.busy}
        disabled={!online}
      />

      <PersonSheet
        visible={personSheetOpen}
        onClose={() => setPersonSheetOpen(false)}
        people={draft.people}
        selectedId={person?.id ?? null}
        noOneSelected={!person}
        onSelect={(id) => ask.setHomePerson(id)}
        onNoOne={() => ask.setHomePerson(null)}
        onSomeoneNew={() => {
          setPersonSheetOpen(false);
          router.push("/memory/add");
        }}
        notes={null}
      />
      <DailyLimitHost />
    </Screen>
  );
}

const styles = StyleSheet.create({
  // The Screen's own 16 gap is off: this screen sets every distance itself.
  content: { gap: 0, flexGrow: 1 },
  // The history button is 44 wide with a 20 icon, so it sits 10 from the edge.
  header: { flexDirection: "row", alignItems: "flex-start", gap: 8, paddingTop: 4, marginRight: -10 },
  headerTexts: { flex: 1 },
  h1: { ...textStyles.h1, color: colors.text },
  subline: { ...textStyles.bodySmall, color: colors.textSecondary, marginTop: 2 },
  greeting: { flexDirection: "row", gap: 12, marginTop: 24 },
  greetingText: { flex: 1, marginTop: 4, fontSize: 16, lineHeight: 24.8, color: colors.text },
  starters: { marginTop: 24 },
  starterList: { gap: 8 },
  starter: {
    minHeight: 48,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: radius.input,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  starterPressed: { backgroundColor: colors.bg },
  starterText: { flex: 1, fontFamily: fonts.medium, fontSize: 15, lineHeight: 21, color: colors.text },
  gap: { flexGrow: 1, minHeight: 20 },
  pillRow: { flexDirection: "row", alignItems: "center", gap: 4, marginBottom: 10 },
  pill: { flexShrink: 1 },
  banner: { marginBottom: 10 },
});
