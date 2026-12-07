// Ask Lovli conversations and the request that answers them (spec 5.7).
//
// This provider sits above the Stack, next to the reply draft, so a question
// keeps being answered when the user leaves the conversation screen, and the
// home, the conversation and the history all read the same list.
//
// The backend keeps one thread per account: whichever conversation was sent
// last. So one conversation here is "the account's" (`serverId`). Deleting
// that one also deletes the account's copy. The others live on this phone
// only (decision 8).
//
// The sending rules are the ones the screen has always had: one question at a
// time, only turns that went through are sent as history, and a message that
// fails stays in the conversation, marked, so it can be retried.
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { askLovli, deleteAskThread } from "@/src/api/endpoints";
import { isDailyLimitError } from "@/src/api/client";
import { useAuth } from "@/src/context/AuthContext";
import { useReplyDraft } from "@/src/context/ReplyDraftContext";
import { track } from "@/src/lib/analytics";
import { askStore } from "@/src/lib/ask-conversations";
import {
  AskConversation,
  MAX_ASK_MESSAGES,
  conversationFromServer,
  conversationTitle,
  findServerConversation,
  historyFor,
  sortConversations,
} from "@/src/utils/ask-logic";

type AskValue = {
  /** False until the conversations on this phone have been read. */
  ready: boolean;
  /** Newest first. */
  conversations: AskConversation[];
  /** The conversation that is open, if any. */
  current: AskConversation | null;
  /** Lovli is answering in the open conversation. */
  typing: boolean;
  /** A question is being answered somewhere: nothing else can be sent yet. */
  busy: boolean;
  /** Whose notes the next new conversation will use (the pill on the home). */
  homePersonId: string | null;
  setHomePerson: (id: string | null) => void;
  /** Start a new conversation with this first message and open it. */
  start: (text: string, personId: string | null) => boolean;
  open: (id: string) => void;
  /** Send in the open conversation. False when nothing was sent. */
  send: (text: string) => boolean;
  retry: (messageId: string) => void;
  /** The open conversation stops using its person's notes. */
  removePerson: () => void;
  /** Delete one conversation. Throws when the account's copy cannot be deleted. */
  remove: (id: string) => Promise<void>;
  /** A person was deleted: no conversation uses their notes any more. */
  forgetPerson: (personId: string) => void;
};

const AskContext = createContext<AskValue | null>(null);

let idCounter = 0;
const makeId = (prefix: string) =>
  `${prefix}-${Date.now()}-${++idCounter}-${Math.random().toString(36).slice(2, 6)}`;

export const AskProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, bootstrap } = useAuth();
  const { openLimit, refreshUsage } = useReplyDraft();

  const [ready, setReady] = useState(false);
  const [conversations, setConversations] = useState<AskConversation[]>([]);
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [typingId, setTypingId] = useState<string | null>(null);
  const [homePersonId, setHomePersonId] = useState<string | null>(null);

  // The same values for the async code, which must never read a stale render.
  const listRef = useRef<AskConversation[]>([]);
  const serverIdRef = useRef<string | null>(null);
  const typingRef = useRef<string | null>(null);
  // Changes whenever the signed in account changes. A reply that comes back
  // for an earlier session is dropped.
  const sessionRef = useRef(0);

  const commit = useCallback((next: AskConversation[]) => {
    listRef.current = next;
    setConversations(next);
  }, []);

  const ids = () => listRef.current.map((c) => c.id);

  const update = useCallback(
    (id: string, change: (c: AskConversation) => AskConversation): AskConversation | null => {
      const index = listRef.current.findIndex((c) => c.id === id);
      if (index < 0) return null;
      const changed = change(listRef.current[index]);
      const next = [...listRef.current];
      next[index] = changed;
      commit(next);
      askStore.save(changed, next.map((c) => c.id), serverIdRef.current);
      return changed;
    },
    [commit],
  );

  // ---- Loading: at sign in, and again for a different account ----
  const userId = user?.id ?? null;
  useEffect(() => {
    sessionRef.current += 1;
    const session = sessionRef.current;
    typingRef.current = null;
    serverIdRef.current = null;
    listRef.current = [];
    setTypingId(null);
    setCurrentId(null);
    setHomePersonId(null);
    setConversations([]);
    setReady(false);
    if (!userId) return;
    askStore.load().then((state) => {
      if (sessionRef.current !== session) return;
      serverIdRef.current = state.serverId;
      commit(state.conversations);
      setReady(true);
    });
  }, [commit, userId]);

  // ---- The account's thread (a new phone, a reinstall, another device) ----
  // If this phone already has that conversation it is only noted as the
  // account's. If not, it is added, once.
  const accountThread = bootstrap?.ask_thread;
  useEffect(() => {
    if (!ready || !accountThread || accountThread.length === 0) return;
    const match = findServerConversation(listRef.current, accountThread);
    if (match) {
      if (serverIdRef.current !== match) {
        serverIdRef.current = match;
        askStore.saveIndex(ids(), match);
      }
      return;
    }
    const restored = conversationFromServer(accountThread, makeId("conv"));
    if (restored.messages.length === 0) return;
    const next = [...listRef.current, restored];
    serverIdRef.current = restored.id;
    commit(next);
    askStore.save(restored, next.map((c) => c.id), restored.id);
  }, [accountThread, commit, ready]);

  // ---- Sending ----
  const deliver = useCallback(
    async (conversationId: string, messageId: string, text: string, personId: string | null) => {
      const session = sessionRef.current;
      const conversation = listRef.current.find((c) => c.id === conversationId);
      if (!conversation) return;
      const history = historyFor(conversation.messages, messageId);
      typingRef.current = conversationId;
      setTypingId(conversationId);
      try {
        const { reply } = await askLovli(text, history, personId);
        if (sessionRef.current !== session) return;
        const answered = update(conversationId, (c) => ({
          ...c,
          messages: [...c.messages, { id: makeId("msg"), role: "lovli" as const, text: reply }].slice(
            -MAX_ASK_MESSAGES,
          ),
          updatedAt: new Date().toISOString(),
        }));
        if (!answered) {
          // The conversation was deleted while Lovli was answering. The
          // account now holds a copy of it, which the user asked to be gone.
          deleteAskThread().catch(() => {});
          serverIdRef.current = null;
          askStore.saveIndex(ids(), null);
        } else {
          // The account's thread is now this conversation.
          serverIdRef.current = conversationId;
          askStore.saveIndex(ids(), conversationId);
        }
        refreshUsage(); // an answer uses one of the day's replies
      } catch (err) {
        if (sessionRef.current !== session) return;
        // Out of replies for today: the sheet says so. openLimit also records it.
        if (isDailyLimitError(err)) openLimit();
        update(conversationId, (c) => ({
          ...c,
          messages: c.messages.map((m) => (m.id === messageId ? { ...m, failed: true } : m)),
        }));
      } finally {
        if (sessionRef.current === session) {
          typingRef.current = null;
          setTypingId(null);
        }
      }
    },
    [openLimit, refreshUsage, update],
  );

  const sendIn = useCallback(
    (conversationId: string, raw: string): boolean => {
      const text = raw.trim();
      if (!text || typingRef.current) return false;
      const messageId = makeId("msg");
      const conversation = update(conversationId, (c) => ({
        ...c,
        messages: [...c.messages, { id: messageId, role: "user" as const, text }].slice(-MAX_ASK_MESSAGES),
        updatedAt: new Date().toISOString(),
      }));
      if (!conversation) return false;
      track("ask_lovli_message_sent", { has_person: !!conversation.personId });
      deliver(conversationId, messageId, text, conversation.personId);
      return true;
    },
    [deliver, update],
  );

  const start = useCallback(
    (raw: string, personId: string | null): boolean => {
      const text = raw.trim();
      if (!text || typingRef.current) return false;
      const now = new Date().toISOString();
      const conversation: AskConversation = {
        id: makeId("conv"),
        title: conversationTitle(text),
        personId,
        messages: [],
        createdAt: now,
        updatedAt: now,
      };
      const next = [conversation, ...listRef.current];
      commit(next);
      askStore.save(conversation, next.map((c) => c.id), serverIdRef.current);
      setCurrentId(conversation.id);
      return sendIn(conversation.id, text);
    },
    [commit, sendIn],
  );

  const open = useCallback((id: string) => setCurrentId(id), []);

  const send = useCallback(
    (text: string): boolean => (currentId ? sendIn(currentId, text) : false),
    [currentId, sendIn],
  );

  const retry = useCallback(
    (messageId: string) => {
      if (!currentId || typingRef.current) return;
      const conversation = listRef.current.find((c) => c.id === currentId);
      const message = conversation?.messages.find((m) => m.id === messageId);
      if (!conversation || !message || !message.failed) return;
      update(currentId, (c) => ({
        ...c,
        messages: c.messages.map((m) => (m.id === messageId ? { ...m, failed: false } : m)),
        updatedAt: new Date().toISOString(),
      }));
      // The person goes with a retry too, as with the first try.
      deliver(currentId, messageId, message.text, conversation.personId);
    },
    [currentId, deliver, update],
  );

  const removePerson = useCallback(() => {
    if (currentId) update(currentId, (c) => ({ ...c, personId: null }));
  }, [currentId, update]);

  const remove = useCallback(
    async (id: string) => {
      // The account's copy goes first. If that fails nothing is removed here,
      // or the conversation would come back at the next sign in.
      if (serverIdRef.current === id) {
        await deleteAskThread();
        serverIdRef.current = null;
      }
      const next = listRef.current.filter((c) => c.id !== id);
      commit(next);
      setCurrentId((current) => (current === id ? null : current));
      await askStore.remove(id, next.map((c) => c.id), serverIdRef.current);
    },
    [commit],
  );

  const forgetPerson = useCallback(
    (personId: string) => {
      setHomePersonId((current) => (current === personId ? null : current));
      listRef.current
        .filter((c) => c.personId === personId)
        .forEach((c) => update(c.id, (found) => ({ ...found, personId: null })));
    },
    [update],
  );

  // The store was cleared (logout, a forced sign out, "Delete all my data"):
  // memory empties with it, and an answer still on its way is dropped.
  useEffect(
    () =>
      askStore.onCleared(() => {
        sessionRef.current += 1;
        typingRef.current = null;
        serverIdRef.current = null;
        setTypingId(null);
        setCurrentId(null);
        setHomePersonId(null);
        commit([]);
      }),
    [commit],
  );

  const sorted = useMemo(() => sortConversations(conversations), [conversations]);
  const current = useMemo(
    () => (currentId ? conversations.find((c) => c.id === currentId) || null : null),
    [conversations, currentId],
  );

  const value = useMemo<AskValue>(
    () => ({
      ready,
      conversations: sorted,
      current,
      typing: !!typingId && typingId === currentId,
      busy: !!typingId,
      homePersonId,
      setHomePerson: setHomePersonId,
      start,
      open,
      send,
      retry,
      removePerson,
      remove,
      forgetPerson,
    }),
    [
      ready, sorted, current, typingId, currentId, homePersonId, start, open, send, retry, removePerson,
      remove, forgetPerson,
    ],
  );

  return <AskContext.Provider value={value}>{children}</AskContext.Provider>;
};

export const useAsk = (): AskValue => {
  const ctx = useContext(AskContext);
  if (!ctx) throw new Error("useAsk must be used within AskProvider");
  return ctx;
};
