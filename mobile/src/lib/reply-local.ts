// What Reply home remembers on this phone between sessions:
//   last_person_id  the person in the last successful generation, for the
//                   "Picking up where you left off?" card
//   last_used       when each person was last used, for "Last chat with Lovli"
//   has_real_reply  the example card shows only until the first real reply
// Cleared on logout. "Delete all my data" forgets the people in it.
import { REPLY_LOCAL_KEY } from "@/src/config/storage-keys";
import { storage } from "@/src/utils/storage";

export type ReplyLocal = {
  last_person_id: string | null;
  last_used: Record<string, string>;
  has_real_reply: boolean;
};

export const DEFAULT_REPLY_LOCAL: ReplyLocal = {
  last_person_id: null,
  last_used: {},
  has_real_reply: false,
};

export const readReplyLocal = async (): Promise<ReplyLocal> => {
  try {
    const raw = await storage.getItem<string>(REPLY_LOCAL_KEY, "");
    if (!raw) return { ...DEFAULT_REPLY_LOCAL, last_used: {} };
    const parsed = JSON.parse(raw) as Partial<ReplyLocal>;
    return {
      last_person_id: typeof parsed.last_person_id === "string" ? parsed.last_person_id : null,
      last_used: parsed.last_used && typeof parsed.last_used === "object" ? parsed.last_used : {},
      has_real_reply: parsed.has_real_reply === true,
    };
  } catch {
    return { ...DEFAULT_REPLY_LOCAL, last_used: {} };
  }
};

const write = async (next: ReplyLocal): Promise<void> => {
  await storage.setItem(REPLY_LOCAL_KEY, JSON.stringify(next)).catch(() => {});
};

/** A real generation came back. `personId` is null when nobody was selected. */
export const recordRealReply = async (personId: string | null): Promise<ReplyLocal> => {
  const current = await readReplyLocal();
  const next: ReplyLocal = {
    has_real_reply: true,
    last_person_id: personId ?? current.last_person_id,
    last_used: personId
      ? { ...current.last_used, [personId]: new Date().toISOString() }
      : current.last_used,
  };
  await write(next);
  return next;
};

/** "Delete all my data": the people are gone, so forget them here too. */
export const forgetPeopleLocally = async (): Promise<ReplyLocal> => {
  const current = await readReplyLocal();
  const next: ReplyLocal = { ...current, last_person_id: null, last_used: {} };
  await write(next);
  return next;
};

/** One person was deleted: forget when they were last used. */
export const forgetPersonLocally = async (personId: string): Promise<ReplyLocal> => {
  const current = await readReplyLocal();
  const { [personId]: _gone, ...lastUsed } = current.last_used;
  const next: ReplyLocal = {
    ...current,
    last_person_id: current.last_person_id === personId ? null : current.last_person_id,
    last_used: lastUsed,
  };
  await write(next);
  return next;
};
