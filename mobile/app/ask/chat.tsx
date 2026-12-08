// An Ask Lovli conversation (spec 5.7). Pushed over the tabs, so there is no
// bottom navigation. Title bar with the options button, the line that says
// whose notes are in use, the messages, and the input pinned to the bottom.
//
// The conversation and the request that answers it live in AskContext, so
// the answer still arrives if the user steps out and comes back.
import React, { useEffect, useRef, useState } from "react";
import { Keyboard, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AskInput } from "@/src/components/ask/AskInput";
import { useAiConsentGate } from "@/src/hooks/useAiConsent";
import { Banner } from "@/src/components/Banner";
import { ChatBubble } from "@/src/components/ChatBubble";
import { Dialog } from "@/src/components/Dialog";
import { ListRow } from "@/src/components/GroupedList";
import { Icon } from "@/src/components/Icon";
import { LoadingDots } from "@/src/components/LoadingDots";
import { LovliAvatar } from "@/src/components/LovliAvatar";
import { Screen, useSidePadding } from "@/src/components/Screen";
import { Sheet } from "@/src/components/Sheet";
import { TitleBar } from "@/src/components/TitleBar";
import { useFocusRing } from "@/src/components/focus";
import { DailyLimitHost } from "@/src/components/reply/DailyLimitHost";
import { extractErrorMessage } from "@/src/api/client";
import { useAsk } from "@/src/context/AskContext";
import { useReplyDraft } from "@/src/context/ReplyDraftContext";
import { useToast } from "@/src/context/ToastContext";
import { useKeyboardVisible } from "@/src/hooks/useKeyboardVisible";
import { useOnline } from "@/src/hooks/useOnline";
import { AskMessage, DELETE_CONVERSATION, latestAnswerId, splitParagraphs } from "@/src/utils/ask-logic";
import { remainingReplies } from "@/src/utils/reply-logic";
import { colors, fontFor, fonts, motion, radius } from "@/src/theme";

const FailedMessage: React.FC<{ message: AskMessage; onRetry: () => void }> = ({ message, onRetry }) => {
  const { focusProps, ringStyle } = useFocusRing();
  return (
    <Pressable
      onPress={onRetry}
      accessibilityRole="button"
      accessibilityLabel={`${message.text}. Not sent. Tap to retry`}
      testID="retry-send"
      {...focusProps}
      style={[styles.failed, ringStyle]}
    >
      <ChatBubble text={message.text} variant="failed" fill testID="failed-message" />
      <View style={styles.retryRow}>
        <Icon name="alert-triangle" size={15} color={colors.negative} />
        <Text style={styles.retryText}>Not sent. Tap to retry</Text>
      </View>
    </Pressable>
  );
};

const FollowUpPill: React.FC<{ label: string; onPress: () => void; testID?: string }> = ({
  label,
  onPress,
  testID,
}) => {
  const { focusProps, ringStyle } = useFocusRing();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      testID={testID}
      {...focusProps}
      style={({ pressed }) => [styles.followUp, pressed && styles.followUpPressed, ringStyle]}
    >
      <Text style={styles.followUpText}>{label}</Text>
    </Pressable>
  );
};

export default function AskChatScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const side = useSidePadding();
  const toast = useToast();
  const ask = useAsk();
  const draft = useReplyDraft();
  const ensureConsent = useAiConsentGate();
  const keyboardVisible = useKeyboardVisible();
  const online = useOnline();
  const removeFocus = useFocusRing();

  const [input, setInput] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const scrollRef = useRef<ScrollView>(null);
  // The first layout jumps to the newest message. Later ones glide.
  const settled = useRef(false);
  // This screen is on its way out (after a delete, or "New conversation").
  const leaving = useRef(false);

  const conversation = ask.current;
  const messages = conversation?.messages ?? [];
  // A person deleted since the conversation started counts as nobody.
  const person = conversation?.personId
    ? draft.people.find((p) => p.id === conversation.personId) || null
    : null;
  const answerId = latestAnswerId(messages);

  // Opened with no conversation (a stale link, or the data was deleted).
  const missing = ask.ready && !conversation;
  useEffect(() => {
    if (missing && !leaving.current) router.dismissTo("/(tabs)/ask-lovli");
  }, [missing, router]);

  const send = async () => {
    if (!input.trim() || ask.busy || !online) return;
    // Free plan with nothing left today: the sheet, and the text stays here.
    if (draft.usageReady && remainingReplies(draft.usage) <= 0) {
      Keyboard.dismiss();
      draft.openLimit();
      return;
    }
    // Reached only after a yes, unless it was turned off since.
    if (!(await ensureConsent())) return;
    if (ask.send(input)) setInput("");
  };

  const writeReply = () => {
    leaving.current = true;
    if (person) draft.seedDraft({ personId: person.id });
    router.dismissTo("/(tabs)/reply");
  };

  const newConversation = () => {
    setMenuOpen(false);
    leaving.current = true;
    router.dismissTo("/(tabs)/ask-lovli");
  };

  const askToDelete = () => {
    setMenuOpen(false);
    // The sheet has to be gone before the dialog can come up.
    setTimeout(() => setConfirmOpen(true), motion.sheet);
  };

  const confirmDelete = async () => {
    if (!conversation || deleting) return;
    setDeleting(true);
    leaving.current = true;
    try {
      await ask.remove(conversation.id);
      setConfirmOpen(false);
      router.back();
    } catch (err) {
      leaving.current = false;
      setConfirmOpen(false);
      toast.error(extractErrorMessage(err, DELETE_CONVERSATION.failed));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Screen
      testID="ask-chat-page"
      scroll={false}
      padding="none"
      contentStyle={{ gap: 0, paddingBottom: keyboardVisible ? 8 : Math.max(insets.bottom, 16) }}
    >
      <TitleBar
        title="Ask Lovli"
        backTestID="ask-chat-back"
        rightIcon={{
          icon: "dots-horizontal",
          accessibilityLabel: "Conversation options",
          onPress: () => {
            Keyboard.dismiss();
            setMenuOpen(true);
          },
          testID: "ask-chat-options",
        }}
      />

      <ScrollView
        ref={scrollRef}
        style={styles.flex}
        contentContainerStyle={[styles.messages, { paddingHorizontal: side }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        onContentSizeChange={() => {
          scrollRef.current?.scrollToEnd({ animated: settled.current });
          settled.current = true;
        }}
      >
        {person ? (
          <View style={styles.notesRow} testID="ask-notes-row">
            <Icon name="user" size={15} color={colors.textSecondary} />
            <Text style={[styles.notesText, { fontFamily: fontFor(person.nickname) }]}>
              {`Using ${person.nickname}'s notes`}
            </Text>
            <Pressable
              onPress={ask.removePerson}
              accessibilityRole="button"
              accessibilityLabel={`Remove. Stop using ${person.nickname}'s notes`}
              testID="ask-remove-person"
              {...removeFocus.focusProps}
              style={[styles.remove, removeFocus.ringStyle]}
            >
              {({ pressed }) => (
                <Text style={[styles.removeText, pressed && { color: colors.brandPressed }]}>Remove</Text>
              )}
            </Pressable>
          </View>
        ) : null}

        <View style={styles.list}>
          {messages.map((m) => {
            if (m.role === "user") {
              return m.failed ? (
                <FailedMessage key={m.id} message={m} onRetry={async () => {
                    if (await ensureConsent()) ask.retry(m.id);
                  }} />
              ) : (
                <ChatBubble key={m.id} text={m.text} variant="user" testID="ask-user-message" />
              );
            }
            return (
              <React.Fragment key={m.id}>
                <View style={styles.lovliRow} testID="ask-lovli-message">
                  <LovliAvatar size={32} />
                  <View style={styles.paragraphs}>
                    {splitParagraphs(m.text).map((p, i) => (
                      <Text key={i} selectable style={[styles.paragraph, { fontFamily: fontFor(p) }]}>
                        {p}
                      </Text>
                    ))}
                  </View>
                </View>
                {m.id === answerId && !ask.typing ? (
                  <View style={styles.followUps}>
                    <FollowUpPill label="Write me a reply" onPress={writeReply} testID="ask-write-reply" />
                  </View>
                ) : null}
              </React.Fragment>
            );
          })}

          {ask.typing ? (
            <View
              style={styles.typingRow}
              accessible
              accessibilityRole="progressbar"
              accessibilityLabel="Lovli is writing"
              accessibilityLiveRegion="polite"
              testID="typing-indicator"
            >
              <LovliAvatar size={32} />
              <LoadingDots color={colors.brand} />
            </View>
          ) : null}
        </View>
      </ScrollView>

      <View style={[styles.bottom, { paddingHorizontal: side }]}>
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
          onSend={send}
          placeholder="Message Lovli..."
          busy={ask.busy}
          disabled={!online}
        />
      </View>

      <Sheet visible={menuOpen} onClose={() => setMenuOpen(false)} testID="ask-chat-menu">
        <ListRow
          icon="plus"
          title="New conversation"
          chevron={false}
          onPress={newConversation}
          testID="ask-menu-new"
        />
        <View style={styles.menuDivider} />
        <ListRow
          icon="trash"
          title="Delete conversation"
          destructive
          chevron={false}
          onPress={askToDelete}
          testID="ask-menu-delete"
        />
      </Sheet>
      <Dialog
        visible={confirmOpen}
        title={DELETE_CONVERSATION.title}
        body={DELETE_CONVERSATION.body}
        confirmLabel={DELETE_CONVERSATION.confirm}
        cancelLabel={DELETE_CONVERSATION.cancel}
        destructive
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setConfirmOpen(false)}
        testID="ask-delete-dialog"
      />
      <DailyLimitHost />
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  messages: { flexGrow: 1, paddingTop: 4, paddingBottom: 20 },
  // The link is 44 tall for the finger, and pulled in so the row stays one line high.
  notesRow: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 16 },
  notesText: { fontSize: 13, lineHeight: 18.5, color: colors.textSecondary, flexShrink: 1 },
  remove: { minHeight: 44, marginVertical: -12, paddingHorizontal: 6, justifyContent: "center" },
  removeText: { fontFamily: fonts.bold, fontSize: 13, lineHeight: 18.5, color: colors.brand },
  list: { gap: 20 },
  lovliRow: { flexDirection: "row", gap: 12 },
  paragraphs: { flex: 1, paddingTop: 3, gap: 12 },
  paragraph: { fontSize: 16, lineHeight: 25.6, color: colors.text },
  followUps: { flexDirection: "row", flexWrap: "wrap", gap: 8, paddingLeft: 44 },
  followUp: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    justifyContent: "center",
  },
  followUpPressed: { backgroundColor: colors.bg },
  followUpText: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 20, color: colors.brand },
  failed: { alignSelf: "flex-end", alignItems: "flex-end", maxWidth: "82%" },
  retryRow: {
    minHeight: 44,
    marginTop: -2,
    marginBottom: -10,
    paddingHorizontal: 2,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  retryText: { fontFamily: fonts.bold, fontSize: 13, lineHeight: 18.5, color: colors.negative },
  typingRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  bottom: { paddingTop: 8 },
  banner: { marginBottom: 10 },
  menuDivider: { height: 1, backgroundColor: colors.border },
});
