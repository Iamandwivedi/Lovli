// Shared AsyncStorage keys (cleared on logout / data-deletion flows).
// The single Ask Lovli thread of earlier builds. Nothing writes it any more:
// it is read once, turned into a conversation, and removed.
export const ASK_THREAD_KEY = "lovli_ask_thread";
// Ask Lovli conversations on this phone: an index ({ ids, serverId }) and one
// key per conversation. Cleared through askStore.clear(), never one by one.
export const ASK_CONVERSATIONS_KEY = "lovli_ask_conversations";
export const ASK_CONVERSATION_PREFIX = "lovli_ask_conversation:";
// Pending Ask Lovli context (e.g. "Ask Lovli about this" from Decode) —
// consumed and removed when the Ask Lovli tab gains focus.
export const ASK_PENDING_KEY = "lovli_ask_pending";
export const GOAL_KEY = "lovli_goal";
// Local preference bag: { default_vibe, dating, notif_reminders, notif_checkin, face_id }
export const PREFS_KEY = "lovli_prefs";
// The old intent step's "same as last time" memory. Nothing writes it any
// more. The key stays so a value left by an older build is still cleared.
export const LAST_INTENT_KEY = "lovli_last_intent";
// The notes switches on What Lovli keeps and the person profile. Device only:
// { use_notes, suggest_notes, per_person: { [personId]: boolean } }
export const NOTES_PREFS_KEY = "lovli_notes_prefs";
// "Lovli noticed" guesses waiting for Keep or Not true. Device only, at most
// 3 per person, dropped after 14 days: { [personId]: PendingGuess[] }
export const PENDING_GUESSES_KEY = "lovli_pending_guesses";
// What Reply home remembers between sessions:
// { last_person_id, last_used: { [personId]: ISO time }, has_real_reply }
export const REPLY_LOCAL_KEY = "lovli_reply_local";
// Which saved facts the user typed themselves, for the "Added by you" line.
// The server stores no source on a fact, so this lives on the phone:
// { [personId]: string[] } (the fact texts, lower case)
export const FACT_SOURCES_KEY = "lovli_fact_sources";
// The answer to "may what you share be sent to Anthropic": { value, synced }.
// The account holds the record. This copy lets the app decide at launch and
// offline, and carries an answer the account does not have yet.
export const AI_CONSENT_KEY = "lovli_ai_consent";
