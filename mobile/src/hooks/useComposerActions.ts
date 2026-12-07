// What the composer's two buttons do, shared by Reply home and the tools.
//
// "Upload screenshot": ask for photo access if needed, open the picker, check
// the size, then hand the image to the screen. "Paste a message": read the
// clipboard only on this tap, never on its own, and hand the text over.
//
// Things that go wrong come back as state for the screen to draw, never as a
// lost input: photo access declined (a banner above the composer, 6.3) and
// the picker not opening (a banner inside the composer, 6.1).
import { useCallback, useState } from "react";
import * as Clipboard from "expo-clipboard";
import * as ImagePicker from "expo-image-picker";
import { useToast } from "@/src/context/ToastContext";
import { haptic } from "@/src/lib/haptics";

// The picker's own check, before compression. The server's limit is checked
// again after compression (prepareShot).
const MAX_PICKED_BYTES = 8 * 1024 * 1024;

type Options = {
  onImage: (asset: ImagePicker.ImagePickerAsset) => void;
  onPasted: (text: string) => void;
};

export const useComposerActions = ({ onImage, onPasted }: Options) => {
  const toast = useToast();
  const [photosDenied, setPhotosDenied] = useState(false);
  const [pickerUnavailable, setPickerUnavailable] = useState(false);

  const paste = useCallback(async () => {
    try {
      const text = (await Clipboard.getStringAsync()).trim();
      if (!text) {
        toast.show("Nothing to paste yet. Copy their message first.", "default", "clipboard");
        return;
      }
      haptic.success();
      onPasted(text);
    } catch {
      toast.error("Could not read the clipboard.");
    }
  }, [onPasted, toast]);

  const upload = useCallback(async () => {
    setPickerUnavailable(false);
    try {
      const { status } = await ImagePicker.getMediaLibraryPermissionsAsync();
      let granted = status === "granted";
      if (!granted) {
        const asked = await ImagePicker.requestMediaLibraryPermissionsAsync();
        granted = asked.status === "granted";
      }
      if (!granted) {
        setPhotosDenied(true);
        return;
      }
      setPhotosDenied(false);
      const picked = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsMultipleSelection: false,
        quality: 0.85,
        exif: false,
      });
      if (picked.canceled) return;
      const asset = picked.assets[0];
      if (!asset?.uri || (asset.fileSize && asset.fileSize > MAX_PICKED_BYTES)) {
        toast.error("That screenshot is too big. Try one under 8MB.");
        return;
      }
      onImage(asset);
    } catch {
      setPickerUnavailable(true);
    }
  }, [onImage, toast]);

  return {
    paste,
    upload,
    photosDenied,
    dismissPhotosDenied: useCallback(() => setPhotosDenied(false), []),
    pickerUnavailable,
  };
};
