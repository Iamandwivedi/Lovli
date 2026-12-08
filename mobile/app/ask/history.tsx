// Past Ask Lovli conversations (spec 5.7). Title bar, "New conversation", and
// a list of titles: each row opens its conversation, and a trash button
// deletes it after the dialog. With none, the empty state from 6.4.
//
// Only the conversation used most recently is also kept with the account.
// Deleting that one deletes the account's copy too (AskContext.remove).
import React, { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { Button } from "@/src/components/Button";
import { Dialog } from "@/src/components/Dialog";
import { EmptyState } from "@/src/components/EmptyState";
import { GroupedList } from "@/src/components/GroupedList";
import { IconButton } from "@/src/components/IconButton";
import { Screen, useSidePadding } from "@/src/components/Screen";
import { TitleBar } from "@/src/components/TitleBar";
import { useFocusRing } from "@/src/components/focus";
import { extractErrorMessage } from "@/src/api/client";
import { useAsk } from "@/src/context/AskContext";
import { useReplyDraft } from "@/src/context/ReplyDraftContext";
import { useToast } from "@/src/context/ToastContext";
import { AskConversation, DELETE_CONVERSATION, conversationSubtitle } from "@/src/utils/ask-logic";
import { colors, fontFor, textStyles } from "@/src/theme";

const Row: React.FC<{
  conversation: AskConversation;
  subtitle: string;
  onOpen: () => void;
  onDelete: () => void;
}> = ({ conversation, subtitle, onOpen, onDelete }) => {
  const { focusProps, ringStyle } = useFocusRing();
  return (
    <View style={styles.row}>
      <Pressable
        onPress={onOpen}
        accessibilityRole="button"
        accessibilityLabel={`${conversation.title}. ${subtitle}`}
        testID={`ask-history-row-${conversation.id}`}
        {...focusProps}
        style={({ pressed }) => [styles.rowTexts, pressed && styles.pressed, ringStyle]}
      >
        <Text style={[styles.title, { fontFamily: fontFor(conversation.title, "semibold") }]} numberOfLines={1}>
          {conversation.title}
        </Text>
        <Text style={[styles.subtitle, { fontFamily: fontFor(subtitle) }]} numberOfLines={1}>
          {subtitle}
        </Text>
      </Pressable>
      <IconButton
        icon="trash"
        color={colors.textSecondary}
        accessibilityLabel="Delete this conversation"
        onPress={onDelete}
        testID={`ask-history-delete-${conversation.id}`}
      />
    </View>
  );
};

export default function AskHistoryScreen() {
  const router = useRouter();
  const side = useSidePadding();
  const toast = useToast();
  const ask = useAsk();
  const draft = useReplyDraft();

  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const now = new Date();
  const nameOf = (personId: string | null): string | null =>
    personId ? draft.people.find((p) => p.id === personId)?.nickname ?? null : null;

  const goHome = () => router.dismissTo("/(tabs)/ask-lovli");

  const confirmDelete = async () => {
    if (!deleteId || deleting) return;
    setDeleting(true);
    try {
      await ask.remove(deleteId);
    } catch (err) {
      toast.error(extractErrorMessage(err, DELETE_CONVERSATION.failed));
    } finally {
      setDeleting(false);
      setDeleteId(null);
    }
  };

  return (
    <Screen testID="ask-history-page" padding="none" contentStyle={styles.content}>
      <TitleBar title="Conversations" backTestID="ask-history-back" />
      <View style={{ paddingHorizontal: side }}>
        {!ask.ready ? null : ask.conversations.length === 0 ? (
          <EmptyState
            icon="message-dots"
            title="Nothing here yet"
            body="Ask me about a situation and it'll show up here."
            buttonLabel="Ask Lovli"
            onPress={goHome}
            testID="ask-history-empty"
          />
        ) : (
          <>
            <Button
              label="New conversation"
              variant="secondary"
              size="medium"
              iconLeft="plus"
              onPress={goHome}
              testID="ask-history-new"
            />
            <GroupedList style={styles.list} testID="ask-history-list">
              {ask.conversations.map((c) => (
                <Row
                  key={c.id}
                  conversation={c}
                  subtitle={conversationSubtitle(nameOf(c.personId), c.updatedAt, now)}
                  onOpen={() => {
                    ask.open(c.id);
                    router.push("/ask/chat");
                  }}
                  onDelete={() => setDeleteId(c.id)}
                />
              ))}
            </GroupedList>
            <Text style={styles.note}>Titles only. Open a conversation to read it.</Text>
          </>
        )}
      </View>

      <Dialog
        visible={!!deleteId}
        title={DELETE_CONVERSATION.title}
        body={DELETE_CONVERSATION.body}
        confirmLabel={DELETE_CONVERSATION.confirm}
        cancelLabel={DELETE_CONVERSATION.cancel}
        destructive
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteId(null)}
        testID="ask-delete-dialog"
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { gap: 0 },
  list: { marginTop: 16 },
  row: { minHeight: 64, flexDirection: "row", alignItems: "center", gap: 8 },
  rowTexts: { flex: 1, minWidth: 0, paddingVertical: 10 },
  pressed: { opacity: 0.6 },
  title: { fontSize: 16, lineHeight: 22, color: colors.text },
  subtitle: { ...textStyles.secondarySmall, color: colors.textSecondary, marginTop: 2 },
  note: { ...textStyles.secondarySmall, color: colors.textSecondary, marginTop: 12 },
});
