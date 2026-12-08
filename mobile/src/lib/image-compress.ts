// Client-side upload compression (research §12, "Performance on budget Android").
// Most chat screenshots are 2–4 MB PNG; the API caps at 6 MB and budget-Android
// uploads on mobile data are slow. Re-encode to JPEG ≤ ~1.5 MB before sending.
// Best-effort: any failure returns the original asset untouched.
import { Platform } from "react-native";
import type { ImagePickerAsset } from "expo-image-picker";
import { deleteCachedImage, fileSize } from "@/src/lib/image-cache";

export type UploadImage = { uri: string; name: string; type: string };

const MAX_EDGE = 1600; // px — plenty for the model to read chat text
const SKIP_BELOW_BYTES = 700 * 1024; // already small JPEGs go up as-is
const JPEG_QUALITY = 0.8;

export const toUploadImage = (asset: ImagePickerAsset): UploadImage => ({
  uri: asset.uri,
  name: asset.fileName || `chat.${(asset.mimeType || "image/jpeg").split("/").pop()}`,
  type: asset.mimeType || "image/jpeg",
});

export async function compressForUpload(asset: ImagePickerAsset): Promise<UploadImage> {
  const original = toUploadImage(asset);
  if (Platform.OS === "web") return original;
  const isJpeg = (asset.mimeType || "").toLowerCase().includes("jpeg");
  if (isJpeg && asset.fileSize && asset.fileSize < SKIP_BELOW_BYTES) return original;
  try {
    const { ImageManipulator, SaveFormat } = await import("expo-image-manipulator");
    const context = ImageManipulator.manipulate(asset.uri);
    const longest = Math.max(asset.width || 0, asset.height || 0);
    if (longest > MAX_EDGE) {
      const scale = MAX_EDGE / longest;
      context.resize({
        width: Math.round((asset.width || longest) * scale),
        height: Math.round((asset.height || longest) * scale),
      });
    }
    const rendered = await context.renderAsync();
    const saved = await rendered.saveAsync({ compress: JPEG_QUALITY, format: SaveFormat.JPEG });
    rendered.release?.();
    return { uri: saved.uri, name: "chat.jpg", type: "image/jpeg" };
  } catch {
    return original;
  }
}

/** The server refuses anything larger (backend MAX_IMAGE_BYTES). */
export const SERVER_MAX_IMAGE_BYTES = 6 * 1024 * 1024;
/** The image types the server accepts (backend ALLOWED_IMAGE_MIME). */
const SERVER_IMAGE_TYPES = ["image/jpeg", "image/jpg", "image/png", "image/webp"];

export type PreparedShot =
  | { ok: true; upload: UploadImage }
  | { ok: false; reason: "unsupported" | "too_large" };

/**
 * Everything a picked screenshot goes through before it counts as added:
 * compress it, drop the picked copy from the cache once the compressed one
 * exists, then check the type and the size the server will accept. Every
 * screen that takes a screenshot uses this, so the checks cannot drift.
 */
export async function prepareShot(asset: ImagePickerAsset): Promise<PreparedShot> {
  const upload = await compressForUpload(asset);
  const compressed = upload.uri !== asset.uri;
  if (compressed) await deleteCachedImage(asset.uri);
  if (!SERVER_IMAGE_TYPES.includes(upload.type.toLowerCase())) {
    await deleteCachedImage(upload.uri);
    return { ok: false, reason: "unsupported" };
  }
  const size = (await fileSize(upload.uri)) ?? (compressed ? null : asset.fileSize ?? null);
  if (size !== null && size > SERVER_MAX_IMAGE_BYTES) {
    // The picked file is still there when compression fell back to it, so
    // "Try again" can run once more.
    if (compressed) await deleteCachedImage(upload.uri);
    return { ok: false, reason: "too_large" };
  }
  return { ok: true, upload };
}
