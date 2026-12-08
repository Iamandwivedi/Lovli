// The daily limit sheet for whichever screen is in front. Reply home, Your
// replies and Ask Lovli can all run out of replies, and all read one flag in
// the reply draft, so only the focused screen may draw the sheet: two screens
// drawing it would stack two sheets.
import React, { useCallback, useState } from "react";
import { useFocusEffect, useRouter } from "expo-router";
import { DailyLimitSheet } from "@/src/components/reply/DailyLimitSheet";
import { useReplyDraft } from "@/src/context/ReplyDraftContext";

export const DailyLimitHost: React.FC = () => {
  const router = useRouter();
  const { limitOpen, closeLimit, usage } = useReplyDraft();
  const [focused, setFocused] = useState(false);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );
  return (
    <DailyLimitSheet
      visible={focused && limitOpen}
      limit={usage.daily_limit}
      onClose={closeLimit}
      onSeePremium={() => {
        closeLimit();
        router.push({ pathname: "/paywall", params: { source: "limit" } });
      }}
    />
  );
};
