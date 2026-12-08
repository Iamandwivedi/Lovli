// Screenshots on the phone (9.1, item 5).
//
// Picking a screenshot leaves a copy in the app cache, and compressing it
// leaves a second one. "Screenshots you upload: Not saved by Lovli" has to be
// true on the phone too, so both copies are deleted: the picked one as soon
// as the compressed one exists, the compressed one when it is removed,
// replaced or its replies are closed, and anything left over when the app
// starts or the user signs out.
import { Platform } from "react-native";
import * as FileSystem from "expo-file-system/legacy";

const PICKER_DIRS = ["ImagePicker", "ImageManipulator"];

const cacheRoot = (): string | null => {
  if (Platform.OS === "web") return null;
  try {
    return FileSystem.cacheDirectory || null;
  } catch {
    return null;
  }
};

/** Delete one cached image. Only ever touches files inside the app cache. */
export const deleteCachedImage = async (uri?: string | null): Promise<void> => {
  const root = cacheRoot();
  if (!root || !uri || !uri.startsWith(root)) return;
  try {
    await FileSystem.deleteAsync(uri, { idempotent: true });
  } catch {
    // Best effort: the start up sweep catches anything missed here.
  }
};

/** Delete every picked and compressed image left in the cache. */
export const sweepImageCache = async (): Promise<void> => {
  const root = cacheRoot();
  if (!root) return;
  for (const dir of PICKER_DIRS) {
    try {
      await FileSystem.deleteAsync(`${root}${dir}`, { idempotent: true });
    } catch {
      // Best effort.
    }
  }
};

/** Size of a local file in bytes, or null when it cannot be read. */
export const fileSize = async (uri: string): Promise<number | null> => {
  if (Platform.OS === "web") return null;
  try {
    const info = await FileSystem.getInfoAsync(uri);
    return info.exists && typeof info.size === "number" ? info.size : null;
  } catch {
    return null;
  }
};
