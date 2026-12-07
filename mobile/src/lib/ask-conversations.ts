// Ask Lovli conversations on this phone (decision 8).
//
// The backend keeps one thread per account: the conversation used last. The
// app keeps several, so they live here, behind this small interface, until
// the backend can hold them. Moving them there later means replacing this
// file and nothing else.
//
// Each conversation is stored under its own key, with one index key listing
// them, so no single stored value grows without limit. Everything here is
// removed on logout, on a forced sign out and by "Delete all my data".
import {
  ASK_CONVERSATIONS_KEY,
  ASK_CONVERSATION_PREFIX,
  ASK_THREAD_KEY,
} from "@/src/config/storage-keys";
import { AskConversation, conversationFromLegacy } from "@/src/utils/ask-logic";
import { storage } from "@/src/utils/storage";

type Index = {
  ids: string[];
  /** Which conversation the account's single thread mirrors, if any. */
  serverId: string | null;
};

export type AskStoreState = { conversations: AskConversation[]; serverId: string | null };

const itemKey = (id: string) => `${ASK_CONVERSATION_PREFIX}${id}`;

const readJson = async <T>(key: string): Promise<T | null> => {
  try {
    const raw = await storage.getItem<string>(key, "");
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
};

const readIndex = async (): Promise<Index> => {
  const index = await readJson<Partial<Index>>(ASK_CONVERSATIONS_KEY);
  return {
    ids: Array.isArray(index?.ids) ? index.ids.filter((id) => typeof id === "string") : [],
    serverId: typeof index?.serverId === "string" ? index.serverId : null,
  };
};

const writeIndex = async (index: Index): Promise<void> => {
  await storage.setItem(ASK_CONVERSATIONS_KEY, JSON.stringify(index)).catch(() => {});
};

const isConversation = (c: AskConversation | null): c is AskConversation =>
  !!c && typeof c.id === "string" && Array.isArray(c.messages);

// Writes run one after another, in the order they were asked for. Without
// this a save still on its way could land after a clear and put a
// conversation back on a phone that was just signed out.
let tail: Promise<unknown> = Promise.resolve();
const inOrder = <T>(work: () => Promise<T>): Promise<T> => {
  const next = tail.then(work, work);
  tail = next.catch(() => {});
  return next;
};

// Whoever holds the conversations in memory hears when they are cleared, so
// memory and storage empty together.
const clearedListeners = new Set<() => void>();

export const askStore = {
  /** Every conversation on the phone. Also takes in the old single thread, once. */
  load(): Promise<AskStoreState> {
    return inOrder(async () => {
      const index = await readIndex();
      const loaded = await Promise.all(index.ids.map((id) => readJson<AskConversation>(itemKey(id))));
      const conversations = loaded.filter(isConversation);
      let serverId = conversations.some((c) => c.id === index.serverId) ? index.serverId : null;

      // Earlier builds kept one thread under one key. It becomes a conversation.
      const legacy = await readJson<unknown>(ASK_THREAD_KEY);
      if (legacy) {
        const id = `conv-${Date.now()}-legacy`;
        const migrated = conversationFromLegacy(legacy, id);
        if (migrated) {
          conversations.push(migrated);
          await storage.setItem(itemKey(id), JSON.stringify(migrated)).catch(() => {});
          // That thread was also the account's copy.
          if (!serverId) serverId = id;
        }
        await storage.removeItem(ASK_THREAD_KEY);
        await writeIndex({ ids: conversations.map((c) => c.id), serverId });
      }
      return { conversations, serverId };
    });
  },

  /** Save one conversation and the list it belongs to. */
  save(conversation: AskConversation, ids: string[], serverId: string | null): Promise<void> {
    return inOrder(async () => {
      await storage.setItem(itemKey(conversation.id), JSON.stringify(conversation)).catch(() => {});
      await writeIndex({ ids, serverId });
    });
  },

  saveIndex(ids: string[], serverId: string | null): Promise<void> {
    return inOrder(() => writeIndex({ ids, serverId }));
  },

  remove(id: string, ids: string[], serverId: string | null): Promise<void> {
    return inOrder(async () => {
      await storage.removeItem(itemKey(id));
      await writeIndex({ ids, serverId });
    });
  },

  /** Logout, a forced sign out, and "Delete all my data". */
  clear(): Promise<void> {
    // Memory first: nothing that is still answering may save after this.
    clearedListeners.forEach((listener) => listener());
    return inOrder(async () => {
      const index = await readIndex();
      for (const id of index.ids) await storage.removeItem(itemKey(id));
      await storage.removeItem(ASK_CONVERSATIONS_KEY);
      await storage.removeItem(ASK_THREAD_KEY);
    });
  },

  /** Called at the start of every clear. Returns the function that stops listening. */
  onCleared(listener: () => void): () => void {
    clearedListeners.add(listener);
    return () => {
      clearedListeners.delete(listener);
    };
  },
};
