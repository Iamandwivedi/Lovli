// What a composer holds: the typed text, the pasted blocks and one
// screenshot, with the screenshot's whole life (picked, compressed, failed,
// removed) and its cached files.
//
// Reply home's draft (ReplyDraftContext) and every tool screen run on this
// same hook, so the composer behaves the same everywhere: every screen
// compresses the image and checks it against the server's limit (9.1).
//
// The files are the caller's to look after. Whoever holds a screenshot when
// it is sent, cancelled or cleared deletes its cached copies, so "Not saved
// by Lovli" is true on the phone too.
import { useCallback, useMemo, useRef, useState } from "react";
import type { ImagePickerAsset } from "expo-image-picker";
import type { ComposerQuote, ComposerShot, ComposerShotStatus, QuoteSpeaker } from "@/src/components/Composer";
import { deleteCachedImage } from "@/src/lib/image-cache";
import { UploadImage, prepareShot } from "@/src/lib/image-compress";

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

let idCounter = 0;
const newId = (prefix: string) => `${prefix}-${Date.now()}-${++idCounter}`;

/** Deletes both cached copies of a screenshot: the picked image and the compressed one. */
export const deleteShotFiles = (target: DraftShot | null | undefined): void => {
  if (!target) return;
  deleteCachedImage(target.upload?.uri);
  deleteCachedImage(target.asset?.uri);
};

export function useDraftInput() {
  const [text, setText] = useState("");
  const [quotes, setQuotes] = useState<ComposerQuote[]>([]);
  const [shot, setShot] = useState<DraftShot | null>(null);
  const [shotProblem, setShotProblem] = useState<ShotProblem>(null);
  const shotRef = useRef<DraftShot | null>(null);
  shotRef.current = shot;

  // ---- The screenshot ----
  const runPrepare = useCallback(async (id: string, asset: ImagePickerAsset) => {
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
  }, []);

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
    [runPrepare],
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

  const removeShot = useCallback((id: string) => {
    const current = shotRef.current;
    if (!current || current.id !== id) return;
    deleteShotFiles(current);
    shotRef.current = null;
    setShot(null);
  }, []);

  // ---- Pasted blocks ----
  /** A pasted block is the other person's message unless the screen says otherwise. */
  const addQuote = useCallback((pasted: string, speaker: QuoteSpeaker = "them") => {
    const clean = pasted.trim();
    if (!clean) return;
    setQuotes((current) => [...current, { id: newId("quote"), text: clean, speaker }]);
  }, []);
  const toggleQuote = useCallback((id: string) => {
    setQuotes((current) =>
      current.map((q) => (q.id === id ? { ...q, speaker: q.speaker === "them" ? "me" : "them" } : q)),
    );
  }, []);
  const removeQuote = useCallback((id: string) => {
    setQuotes((current) => current.filter((q) => q.id !== id));
  }, []);

  const shots = useMemo<ComposerShot[]>(
    () => (shot ? [{ id: shot.id, uri: shot.previewUri, status: shot.status }] : []),
    [shot],
  );

  return {
    text,
    setText,
    quotes,
    setQuotes,
    addQuote,
    toggleQuote,
    removeQuote,
    shot,
    setShot,
    shotRef,
    /** The screenshot as the composer draws it. */
    shots,
    shotProblem,
    setShotProblem,
    attachImage,
    retryShot,
    removeShot,
  };
}
