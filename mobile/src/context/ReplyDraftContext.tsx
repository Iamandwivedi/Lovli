// The reply draft and its request (spec section 4 and 9.1).
//
// This provider sits above the Stack in app/_layout.tsx, so the draft (text,
// pasted blocks, screenshot, person, the per chat notes switch, language,
// situation) and the latest result survive pushing /replies, coming back, a
// failed generation and the limit sheet. Chat text and image uris live here
// and never travel in a route param or an analytics property.
//
// It also owns the request. Cancel aborts the HTTP request itself with an
// AbortController (the backend only skips the count when the connection
// closes), ignores a late response, and shows no banner.
//
// A draft is used up by a successful generation: the composer empties and the
// person stays. What was sent is kept, in memory only, while its replies are
// on screen, so "Regenerate" and the tone chips can send it again. When the
// replies are closed the screenshot file is deleted from the cache.
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { ImagePickerAsset } from "expo-image-picker";
import {
  Language,
  MemoryCard,
  Replies,
  Usage,
  Vibe,
  generateReplies,
  getClientLocalDate,
  getTimezone,
  getUsage,
  listMemoryCards,
  patchSettings,
  platformLabelToValue,
  platformValueToLabel,
} from "@/src/api/endpoints";
import type { ComposerQuote, ComposerShot, ComposerShotStatus } from "@/src/components/Composer";
import { GOAL_KEY } from "@/src/config/storage-keys";
import { DEFAULT_LANGUAGE, languageLabel } from "@/src/constants/languages";
import { useAuth } from "@/src/context/AuthContext";
import { track } from "@/src/lib/analytics";
import { deleteCachedImage, sweepImageCache } from "@/src/lib/image-cache";
import { UploadImage, prepareShot } from "@/src/lib/image-compress";
import {
  DEFAULT_NOTES_PREFS,
  NotesPrefs,
  chatNotesDefault,
  readNotesPrefs,
  writeNotesPrefs,
} from "@/src/lib/notes-prefs";
import { rollBirthdays } from "@/src/lib/birthdays";
import { savePendingGuesses } from "@/src/lib/pending-guesses";
import {
  DEFAULT_REPLY_LOCAL,
  ReplyLocal,
  readReplyLocal,
  recordRealReply,
} from "@/src/lib/reply-local";
import { DEFAULT_PREFS, readLocalPrefs } from "@/src/lib/user-prefs";
import {
  BannerFailure,
  STAGE_MS,
  buildReplyInput,
  classifyGenerationError,
  failureReason,
  replyingToQuote,
} from "@/src/utils/reply-logic";
import { storage } from "@/src/utils/storage";

/**
 * When the Writing screen says "Still working on it". One constant, so it is
 * easy to move once the real response times are known.
 */
export const SLOW_AFTER_MS = 10_000;

/** When to read the count again after a request whose fate is unknown. */
const USAGE_SETTLE_MS = [5_000, 20_000, 60_000];

export type DraftShot = {
  id: string;
  status: ComposerShotStatus;
  /** What the composer draws. */
  previewUri: string;
  /** The picked image. Kept only until it is compressed, or to try again. */
  asset: ImagePickerAsset | null;
  /** The compressed file that gets sent. */
  upload: UploadImage | null;
};

/** Why the last attach did not work: shown as a banner inside the composer. */
export type ShotProblem = "unsupported" | null;

type SentInput = {
  text: string;
  quotes: ComposerQuote[];
  shot: DraftShot | null;
  situation: string | null;
  personId: string | null;
  chatNotes: boolean;
  language: Language;
};

export type ReplyResultMeta = {
  personId: string | null;
  personName: string | null;
  languageLabel: string;
  /** The other person's last pasted message, for "replying to". */
  quote: string | null;
};

export type GenerationBanner = { kind: BannerFailure; toneHint: string | null };

export type ReplyStatus = "idle" | "writing" | "done";

type ReplyDraftValue = {
  // ---- The draft ----
  text: string;
  setText: (text: string) => void;
  quotes: ComposerQuote[];
  addQuote: (text: string) => void;
  toggleQuote: (id: string) => void;
  removeQuote: (id: string) => void;
  shots: ComposerShot[];
  shotProblem: ShotProblem;
  clearShotProblem: () => void;
  attachImage: (asset: ImagePickerAsset) => void;
  retryShot: (id: string) => void;
  removeShot: (id: string) => void;
  personId: string | null;
  person: MemoryCard | null;
  /** The user chose "No one in particular" for this chat. */
  personDismissed: boolean;
  selectPerson: (id: string) => void;
  selectNoOne: () => void;
  chatNotes: boolean;
  setChatNotes: (on: boolean) => void;
  language: Language;
  setLanguage: (language: Language) => void;
  situation: string | null;
  setSituation: (situation: string | null) => void;
  /** Start a draft from somewhere else ("Write me a reply", "Get a reply"). */
  seedDraft: (seed: { text?: string; personId?: string | null; situation?: string | null }) => void;

  // ---- What the reply flow reads ----
  people: MemoryCard[];
  usage: Usage;
  /** False until the limit is known, so "0 left today" never flashes. */
  usageReady: boolean;
  notesPrefs: NotesPrefs;
  updateNotesPrefs: (patch: Partial<NotesPrefs>) => void;
  /** "I'm dating", for the pronoun in Lovli's own strings. */
  dating: string;
  hasRealReply: boolean;
  lastPersonId: string | null;
  /** When each person was last used in a reply, by id, for "Last chat with Lovli". */
  lastUsed: Record<string, string>;
  /** False until the people list has loaded once, so "No one here yet" never flashes. */
  peopleReady: boolean;
  refresh: () => Promise<void>;
  refreshUsage: () => Promise<void>;
  /** After "Delete all my data": forget every person held here. */
  forgetPeople: () => void;

  // ---- The request ----
  status: ReplyStatus;
  slow: boolean;
  keepWaiting: () => void;
  result: Replies | null;
  meta: ReplyResultMeta | null;
  /** The label under the Writing status: who it is for and the language. */
  writingFor: { personName: string | null; languageLabel: string };
  banner: GenerationBanner | null;
  clearBanner: () => void;
  lastCopied: string | null;
  setLastCopied: (text: string | null) => void;
  generate: (toneHint?: string | null) => void;
  cancel: () => void;
  /** The replies were closed: forget them and delete the screenshot file. */
  dismissResult: () => void;
  limitOpen: boolean;
  openLimit: () => void;
  closeLimit: () => void;
};

const ReplyDraftContext = createContext<ReplyDraftValue | null>(null);

let idCounter = 0;
const newId = (prefix: string) => `${prefix}-${Date.now()}-${++idCounter}`;
const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export const ReplyDraftProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, updateUser } = useAuth();
  const userRef = useRef(user);
  userRef.current = user;

  // ---- Draft ----
  const [text, setText] = useState("");
  const [quotes, setQuotes] = useState<ComposerQuote[]>([]);
  const [shot, setShot] = useState<DraftShot | null>(null);
  const [shotProblem, setShotProblem] = useState<ShotProblem>(null);
  const [personId, setPersonId] = useState<string | null>(null);
  const [personDismissed, setPersonDismissed] = useState(false);
  const [chatNotes, setChatNotes] = useState(false);
  const [language, setLanguageState] = useState<Language>(
    (user?.language_preference as Language) || DEFAULT_LANGUAGE,
  );
  const [situation, setSituation] = useState<string | null>(null);

  // ---- Context for the flow ----
  const [people, setPeople] = useState<MemoryCard[]>([]);
  const [peopleReady, setPeopleReady] = useState(false);
  const [usage, setUsage] = useState<Usage>({
    daily_generation_count: user?.daily_generation_count ?? 0,
    daily_limit: user?.daily_limit ?? 0,
    plan: user?.plan ?? "free",
  });
  const [usageReady, setUsageReady] = useState(typeof user?.daily_limit === "number");
  const [notesPrefs, setNotesPrefs] = useState<NotesPrefs>(DEFAULT_NOTES_PREFS);
  const [local, setLocal] = useState<ReplyLocal>(DEFAULT_REPLY_LOCAL);
  const [vibe, setVibe] = useState<Vibe>(DEFAULT_PREFS.default_vibe);
  const [dating, setDating] = useState<string>(DEFAULT_PREFS.dating);
  const [goal, setGoal] = useState("");

  // ---- Request ----
  const [status, setStatus] = useState<ReplyStatus>("idle");
  const [slow, setSlow] = useState(false);
  const [result, setResult] = useState<Replies | null>(null);
  const [meta, setMeta] = useState<ReplyResultMeta | null>(null);
  const [writingFor, setWritingFor] = useState<{ personName: string | null; languageLabel: string }>({
    personName: null,
    languageLabel: languageLabel(language),
  });
  const [banner, setBanner] = useState<GenerationBanner | null>(null);
  const [lastCopied, setLastCopied] = useState<string | null>(null);
  const [limitOpen, setLimitOpen] = useState(false);

  const requestRef = useRef<{ id: number; controller: AbortController } | null>(null);
  const requestSeq = useRef(0);
  const sentRef = useRef<SentInput | null>(null);
  const resultRef = useRef<Replies | null>(null);
  resultRef.current = result;
  const shotRef = useRef<DraftShot | null>(null);
  shotRef.current = shot;

  // The latest draft and settings, for the async request code.
  const latest = useRef({ text, quotes, shot, situation, personId, chatNotes, language, people, notesPrefs, vibe, goal });
  latest.current = { text, quotes, shot, situation, personId, chatNotes, language, people, notesPrefs, vibe, goal };

  const person = useMemo(
    () => (personId ? people.find((c) => c.id === personId) || null : null),
    [personId, people],
  );

  // ---- Loading what the flow needs ----
  const refreshUsage = useCallback(async () => {
    try {
      setUsage(await getUsage(getClientLocalDate()));
      setUsageReady(true);
    } catch {
      // Keep the last known count.
    }
  }, []);

  // After a cancel, a timeout or a dropped connection the server decides
  // whether the request counted, and it may not know for up to a minute. So
  // the count is read again a few times instead of being assumed.
  const settleTimers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const refreshUsageUntilSettled = useCallback(() => {
    settleTimers.current.forEach(clearTimeout);
    refreshUsage();
    settleTimers.current = USAGE_SETTLE_MS.map((ms) => setTimeout(refreshUsage, ms));
  }, [refreshUsage]);
  useEffect(() => () => settleTimers.current.forEach(clearTimeout), []);

  const refresh = useCallback(async () => {
    const [prefs, notes, replyLocal, storedGoal] = await Promise.all([
      readLocalPrefs(),
      readNotesPrefs(),
      readReplyLocal(),
      storage.getItem<string>(GOAL_KEY, "").catch(() => ""),
    ]);
    setVibe(prefs.default_vibe);
    setDating(prefs.dating);
    setNotesPrefs(notes);
    setLocal(replyLocal);
    setGoal(typeof storedGoal === "string" ? storedGoal : "");
    await Promise.all([
      refreshUsage(),
      (async () => {
        try {
          const cards = (await listMemoryCards()) || [];
          setPeople(cards);
          setPeopleReady(true);
          setPersonId((current) => (current && !cards.some((c) => c.id === current) ? null : current));
          // A birthday that has passed moves to next year. Not awaited: the
          // list is already on screen, and this only changes a date.
          rollBirthdays(cards)
            .then((rolled) => {
              if (rolled !== cards) setPeople(rolled);
            })
            .catch(() => {});
        } catch {
          // Keep the people already loaded: a dropped request must not
          // unselect the person the user is writing to.
        }
      })(),
    ]);
  }, [refreshUsage]);

  // ---- Screenshot files ----
  const deleteShotFiles = useCallback((target: DraftShot | null) => {
    if (!target) return;
    deleteCachedImage(target.upload?.uri);
    deleteCachedImage(target.asset?.uri);
  }, []);

  const runPrepare = useCallback(
    async (id: string, asset: ImagePickerAsset) => {
      const prepared = await prepareShot(asset);
      // Cancelled, removed or replaced while it was being compressed.
      if (shotRef.current?.id !== id) {
        if (prepared.ok) deleteCachedImage(prepared.upload.uri);
        return;
      }
      if (prepared.ok) {
        setShot({ id, status: "added", previewUri: prepared.upload.uri, asset: null, upload: prepared.upload });
      } else if (prepared.reason === "unsupported") {
        deleteCachedImage(asset.uri);
        setShot(null);
        setShotProblem("unsupported");
      } else {
        setShot({ id, status: "failed", previewUri: asset.uri, asset, upload: null });
      }
    },
    [],
  );

  const attachImage = useCallback(
    (asset: ImagePickerAsset) => {
      deleteShotFiles(shotRef.current); // one screenshot for now: a new one replaces it
      const id = newId("shot");
      const next: DraftShot = { id, status: "uploading", previewUri: asset.uri, asset, upload: null };
      shotRef.current = next;
      setShot(next);
      setShotProblem(null);
      runPrepare(id, asset);
    },
    [deleteShotFiles, runPrepare],
  );

  const retryShot = useCallback(
    (id: string) => {
      const current = shotRef.current;
      if (!current || current.id !== id) return;
      if (current.asset) {
        const next: DraftShot = { ...current, status: "uploading" };
        shotRef.current = next;
        setShot(next);
        runPrepare(id, current.asset);
      } else if (current.upload) {
        // The server refused it (413). The file is unchanged, so this only
        // clears the failed state and lets the user send again or remove it.
        setShot({ ...current, status: "added" });
      }
    },
    [runPrepare],
  );

  const removeShot = useCallback(
    (id: string) => {
      const current = shotRef.current;
      if (!current || current.id !== id) return;
      deleteShotFiles(current);
      shotRef.current = null;
      setShot(null);
    },
    [deleteShotFiles],
  );

  // ---- Pasted blocks ----
  const addQuote = useCallback((pasted: string) => {
    const clean = pasted.trim();
    if (!clean) return;
    setQuotes((current) => [...current, { id: newId("quote"), text: clean, speaker: "them" }]);
  }, []);
  const toggleQuote = useCallback((id: string) => {
    setQuotes((current) =>
      current.map((q) => (q.id === id ? { ...q, speaker: q.speaker === "them" ? "me" : "them" } : q)),
    );
  }, []);
  const removeQuote = useCallback((id: string) => {
    setQuotes((current) => current.filter((q) => q.id !== id));
  }, []);

  // ---- Person and the per chat notes switch ----
  const selectPerson = useCallback((id: string) => {
    setPersonId(id);
    setPersonDismissed(false);
    setChatNotes(chatNotesDefault(latest.current.notesPrefs, id));
  }, []);
  const selectNoOne = useCallback(() => {
    setPersonId(null);
    setPersonDismissed(true);
    setChatNotes(false);
  }, []);

  // ---- Language: changing it here saves it as the new default (decision 14) ----
  const setLanguage = useCallback(
    (next: Language) => {
      setLanguageState(next);
      patchSettings({ language_preference: next, timezone: getTimezone() })
        .then((updated) => updateUser(updated))
        .catch(() => {
          // The choice still applies to this chat.
        });
    },
    [updateUser],
  );
  useEffect(() => {
    if (user?.language_preference) setLanguageState(user.language_preference as Language);
  }, [user?.language_preference]);

  const updateNotesPrefs = useCallback((patch: Partial<NotesPrefs>) => {
    setNotesPrefs((current) => {
      const next = { ...current, ...patch };
      writeNotesPrefs(next);
      return next;
    });
  }, []);

  const seedDraft = useCallback(
    (seed: { text?: string; personId?: string | null; situation?: string | null }) => {
      if (typeof seed.text === "string") setText(seed.text);
      if (seed.personId) selectPerson(seed.personId);
      if (seed.situation !== undefined) setSituation(seed.situation);
      setBanner(null);
    },
    [selectPerson],
  );

  const openLimit = useCallback(() => {
    track("limit_reached");
    setLimitOpen(true);
  }, []);
  const closeLimit = useCallback(() => setLimitOpen(false), []);

  // ---- The request ----
  const generate = useCallback(
    (toneHint?: string | null) => {
      if (requestRef.current) return; // one request at a time
      const now = latest.current;
      // On Your replies, "Regenerate" and the tone chips send the same input again.
      const regenerating = !!resultRef.current && !!sentRef.current;
      const input: SentInput =
        regenerating && sentRef.current
          ? sentRef.current
          : {
              text: now.text,
              quotes: now.quotes,
              shot: now.shot,
              situation: now.situation,
              personId: now.personId,
              chatNotes: now.chatNotes,
              language: now.language,
            };
      const card = input.personId ? now.people.find((c) => c.id === input.personId) || null : null;
      // "Use People notes when writing replies" off: no person is sent.
      const memoryId = now.notesPrefs.use_notes && card ? card.id : null;
      const label = languageLabel(input.language);

      const id = ++requestSeq.current;
      const controller = new AbortController();
      requestRef.current = { id, controller };
      setStatus("writing");
      setSlow(false);
      setBanner(null);
      setWritingFor({ personName: card?.nickname ?? null, languageLabel: label });
      const slowTimer = setTimeout(() => {
        if (requestRef.current?.id === id) setSlow(true);
      }, SLOW_AFTER_MS);
      const started = Date.now();
      const stillMine = () => requestRef.current?.id === id;

      (async () => {
        try {
          const { manual_text, user_note } = buildReplyInput({
            typed: input.text,
            quotes: input.quotes,
            situation: input.situation,
            toneHint,
          });
          const account = userRef.current;
          const data = await generateReplies(
            {
              platform: platformLabelToValue(platformValueToLabel(account?.preferred_platform || "instagram")),
              vibe: now.vibe,
              language: input.language,
              manual_text,
              memory_card_id: memoryId,
              rich: true,
              goal: now.goal,
              user_note,
              image: input.shot?.upload ?? null,
            },
            { signal: controller.signal },
          );
          // Long enough to read the first status label.
          const wait = STAGE_MS - (Date.now() - started);
          if (wait > 0) await sleep(wait);
          if (!stillMine()) return; // cancelled meanwhile: a late response is ignored

          track("reply_generated", {
            input: input.shot?.upload ? "screenshot" : "text",
            language: input.language,
            vibe: now.vibe,
            has_person: !!memoryId,
          });
          const nextUsage: Usage = {
            daily_generation_count: data.daily_generation_count,
            daily_limit: data.daily_limit,
            plan: data.plan,
          };
          setUsage(nextUsage);
          setUsageReady(true);
          if (userRef.current) updateUser({ ...userRef.current, ...nextUsage });

          // A guess is kept only when this chat's notes switch is on.
          if (input.chatNotes && card && data.suggested_facts && data.suggested_facts.length > 0) {
            savePendingGuesses(card.id, data.suggested_facts, card.facts || []).catch(() => {});
          }
          recordRealReply(input.personId).then(setLocal).catch(() => {});

          if (!regenerating) {
            // The draft is used up: the composer empties, the person stays.
            sentRef.current = input;
            shotRef.current = null;
            setText("");
            setQuotes([]);
            setShot(null);
            setShotProblem(null);
            setSituation(null);
          }
          setMeta({
            personId: input.personId,
            personName: card?.nickname ?? null,
            languageLabel: label,
            quote: replyingToQuote(input.quotes),
          });
          setLastCopied(null);
          setResult(data);
          setStatus("done");
        } catch (err) {
          if (!stillMine()) return; // cancelled: no banner
          const kind = classifyGenerationError(err);
          if (kind === "cancelled") return;
          track("reply_generation_failed", { reason: failureReason(kind) });
          if (kind === "limit") {
            openLimit();
            refreshUsage();
          } else if (kind === "too_large") {
            if (!regenerating && shotRef.current) setShot({ ...shotRef.current, status: "failed" });
          } else {
            setBanner({ kind, toneHint: toneHint ?? null });
            // The count after a timeout or a dropped connection is read from
            // the server, never assumed.
            if (kind === "timeout" || kind === "network") refreshUsageUntilSettled();
          }
          setStatus(resultRef.current ? "done" : "idle");
        } finally {
          clearTimeout(slowTimer);
          if (stillMine()) {
            requestRef.current = null;
            setSlow(false);
          }
        }
      })();
    },
    [openLimit, refreshUsage, refreshUsageUntilSettled, updateUser],
  );

  const cancel = useCallback(() => {
    const request = requestRef.current;
    if (!request) return;
    requestRef.current = null;
    request.controller.abort();
    setSlow(false);
    setStatus(resultRef.current ? "done" : "idle");
    refreshUsageUntilSettled();
  }, [refreshUsageUntilSettled]);

  const keepWaiting = useCallback(() => setSlow(false), []);
  const clearBanner = useCallback(() => setBanner(null), []);
  const clearShotProblem = useCallback(() => setShotProblem(null), []);

  const dismissResult = useCallback(() => {
    const sent = sentRef.current;
    sentRef.current = null;
    if (sent?.shot) deleteShotFiles(sent.shot);
    if (resultRef.current) {
      setBanner(null);
      // The next chat is a new one: its notes switch starts over.
      setChatNotes(chatNotesDefault(latest.current.notesPrefs, latest.current.personId));
    }
    resultRef.current = null;
    setResult(null);
    setMeta(null);
    setLastCopied(null);
    setStatus(requestRef.current ? "writing" : "idle");
  }, [deleteShotFiles]);

  const forgetPeople = useCallback(() => {
    setPeople([]);
    setPersonId(null);
    setPersonDismissed(false);
    setChatNotes(false);
    setLocal((current) => ({ ...current, last_person_id: null, last_used: {} }));
  }, []);

  // ---- Start up, sign in, logout and account deletion ----
  const resetAll = useCallback(() => {
    const request = requestRef.current;
    requestRef.current = null;
    request?.controller.abort();
    settleTimers.current.forEach(clearTimeout);
    settleTimers.current = [];
    deleteShotFiles(shotRef.current);
    if (sentRef.current?.shot) deleteShotFiles(sentRef.current.shot);
    sentRef.current = null;
    shotRef.current = null;
    resultRef.current = null;
    setText("");
    setQuotes([]);
    setShot(null);
    setShotProblem(null);
    setPersonId(null);
    setPersonDismissed(false);
    setChatNotes(false);
    setSituation(null);
    setPeople([]);
    setPeopleReady(false);
    setNotesPrefs(DEFAULT_NOTES_PREFS);
    setLocal(DEFAULT_REPLY_LOCAL);
    setStatus("idle");
    setSlow(false);
    setResult(null);
    setMeta(null);
    setBanner(null);
    setLastCopied(null);
    setLimitOpen(false);
    sweepImageCache();
  }, [deleteShotFiles]);

  const userId = user?.id ?? null;
  useEffect(() => {
    // A cold start, a logout, an account deletion or a different account:
    // nothing from an earlier draft may carry over, files included.
    resetAll();
    if (userId) {
      const account = userRef.current;
      setLanguageState((account?.language_preference as Language) || DEFAULT_LANGUAGE);
      setUsage({
        daily_generation_count: account?.daily_generation_count ?? 0,
        daily_limit: account?.daily_limit ?? 0,
        plan: account?.plan ?? "free",
      });
      setUsageReady(typeof account?.daily_limit === "number");
      refresh();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  const shots = useMemo<ComposerShot[]>(
    () => (shot ? [{ id: shot.id, uri: shot.previewUri, status: shot.status }] : []),
    [shot],
  );

  const hasRealReply =
    local.has_real_reply || usage.daily_generation_count > 0 || (user?.daily_generation_count ?? 0) > 0;

  const value = useMemo<ReplyDraftValue>(
    () => ({
      text,
      setText,
      quotes,
      addQuote,
      toggleQuote,
      removeQuote,
      shots,
      shotProblem,
      clearShotProblem,
      attachImage,
      retryShot,
      removeShot,
      personId,
      person,
      personDismissed,
      selectPerson,
      selectNoOne,
      chatNotes,
      setChatNotes,
      language,
      setLanguage,
      situation,
      setSituation,
      seedDraft,
      people,
      usage,
      usageReady,
      notesPrefs,
      updateNotesPrefs,
      dating,
      hasRealReply,
      lastPersonId: local.last_person_id,
      lastUsed: local.last_used,
      peopleReady,
      refresh,
      refreshUsage,
      forgetPeople,
      status,
      slow,
      keepWaiting,
      result,
      meta,
      writingFor,
      banner,
      clearBanner,
      lastCopied,
      setLastCopied,
      generate,
      cancel,
      dismissResult,
      limitOpen,
      openLimit,
      closeLimit,
    }),
    [
      text, quotes, addQuote, toggleQuote, removeQuote, shots, shotProblem, clearShotProblem,
      attachImage, retryShot, removeShot, personId, person, personDismissed, selectPerson,
      selectNoOne, chatNotes, language, setLanguage, situation, seedDraft, people, usage, usageReady,
      notesPrefs, updateNotesPrefs, dating, hasRealReply, local.last_person_id, local.last_used,
      peopleReady, refresh,
      refreshUsage, forgetPeople, status, slow, keepWaiting, result, meta, writingFor, banner,
      clearBanner, lastCopied, generate, cancel, dismissResult, limitOpen, openLimit, closeLimit,
    ],
  );

  return <ReplyDraftContext.Provider value={value}>{children}</ReplyDraftContext.Provider>;
};

export const useReplyDraft = (): ReplyDraftValue => {
  const ctx = useContext(ReplyDraftContext);
  if (!ctx) throw new Error("useReplyDraft must be used within ReplyDraftProvider");
  return ctx;
};
