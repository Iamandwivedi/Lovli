// Unit tests for the pure gate + reminder-selection logic (final PR).
// Run: node scripts/test-pure-logic.js  (transpiles the TS modules via @babel/core)
/* eslint-disable */
const { transformSync } = require("@babel/core");
const fs = require("fs");
const path = require("path");
const assert = require("assert");

function loadTs(rel) {
  const src = fs.readFileSync(path.join(__dirname, "..", rel), "utf8");
  const { code } = transformSync(src, {
    filename: rel,
    presets: [["@babel/preset-typescript", { allExtensions: true, isTSX: false }]],
    plugins: ["@babel/plugin-transform-modules-commonjs"],
    babelrc: false,
    configFile: false,
  });
  const module = { exports: {} };
  new Function("module", "exports", "require", code)(module, module.exports, require);
  return module.exports;
}

// ---- shouldLock -------------------------------------------------------------
const { shouldLock } = loadTs("src/utils/lock-logic.ts");
const cases = [
  // [pref, platform, transition, expected]
  [true, "ios", "launch", true],
  [true, "android", "launch", true],
  [true, "ios", "background-to-active", true],
  [true, "ios", "other", false],          // inactive→active must NOT lock (FaceID loop)
  [true, "web", "launch", false],         // web never locks
  [true, "web", "background-to-active", false],
  [false, "ios", "launch", false],        // toggle off
  [false, "ios", "background-to-active", false],
];
for (const [pref, platform, t, want] of cases) {
  assert.strictEqual(shouldLock(pref, platform, t), want, `shouldLock(${pref},${platform},${t})`);
}
console.log(`shouldLock: ${cases.length}/${cases.length} pass`);

// ---- upcomingWithDates ------------------------------------------------------
const { upcomingWithDates } = loadTs("src/utils/notification-logic.ts");
const now = new Date(2026, 5, 15, 12, 0, 0); // 15 Jun 2026 noon local
const cards = [
  {
    nickname: "Ananya",
    timeline: [
      { title: "Coffee date", date: "2026-06-20", upcoming: true },        // future → yes
      { title: "Old date", date: "2026-06-01", upcoming: true },           // past → no
      { title: "Today's plan", date: "2026-06-15", upcoming: true },       // 9AM already passed at noon → no
      { title: "Free-text only", date_label: "Coming up — August 9", upcoming: true }, // no real date → no (never parsed)
      { title: "Not upcoming", date: "2026-07-01", upcoming: false },      // not upcoming → no
      { title: "Bad date", date: "20-06-2026", upcoming: true },           // invalid format → no
    ],
  },
  { nickname: "Rohan", timeline: null },                                    // null timeline → safe
];
const out = upcomingWithDates(cards, now);
assert.strictEqual(out.length, 1, `expected 1 reminder, got ${out.length}`);
assert.strictEqual(out[0].title, "Coffee date");
assert.strictEqual(out[0].nickname, "Ananya");
assert.strictEqual(out[0].fireAt.getHours(), 9, "fires at 9:00 AM local");
assert.strictEqual(out[0].fireAt.getDate(), 20);
// same-day before 9AM → included
const early = upcomingWithDates(cards, new Date(2026, 5, 15, 8, 0, 0));
assert.strictEqual(early.length, 2, "today's 9AM reminder included when now < 9AM");
console.log("upcomingWithDates: 6/6 assertions pass");
console.log("ALL PURE-LOGIC TESTS PASS");

// ---- reply-logic (research §5): user_note folding + continuity strip ------
const { buildUserNote, continuityLine, relativeDays } = loadTs("src/utils/reply-logic.ts");
assert.strictEqual(buildUserNote(null, "", undefined), undefined, "empty note is undefined");
assert.strictEqual(buildUserNote("They went cold", "", null), "Situation: they went cold.");
assert.strictEqual(
  buildUserNote("First message", "  her bio says she hikes ", "Funny"),
  "Situation: first message. Note from me: her bio says she hikes Tone adjustment: make the reply funny.",
);
console.log("buildUserNote: 3/3 pass");

const today = new Date(2026, 9, 30); // 30 Oct 2026
assert.strictEqual(relativeDays("2026-10-30", today), "today");
assert.strictEqual(relativeDays("2026-10-29", today), "yesterday");
assert.strictEqual(relativeDays("2026-10-28", today), "2 days ago");
assert.strictEqual(relativeDays("2026-10-31", today), "tomorrow");
assert.strictEqual(relativeDays("2026-11-02", today), "in 3 days");
assert.strictEqual(relativeDays("2026-08-01", today), "3 months ago");
console.log("relativeDays: 6/6 pass");

const aanya = { id: "1", nickname: "Aanya", platform: "Hinge", stage: "Talking" };
assert.strictEqual(continuityLine(aanya, today), "Hinge · Talking", "meta fallback");
assert.strictEqual(continuityLine({ id: "2", nickname: "X" }, today), "nothing saved yet, tap to add");
assert.strictEqual(
  continuityLine({ ...aanya, facts: [{ text: "likes chai dates", kind: "like" }] }, today),
  "I remember: likes chai dates",
);
assert.strictEqual(
  continuityLine({ ...aanya, timeline: [{ title: "she asked about Saturday chai", date: "2026-10-28" }] }, today),
  "last time: she asked about Saturday chai · 2 days ago",
);
assert.strictEqual(
  continuityLine(
    { ...aanya, timeline: [{ title: "first chat", date_label: "12 Oct" }, { title: "Saturday chai", date: "2026-10-31", upcoming: true }] },
    today,
  ),
  "coming up: Saturday chai · tomorrow",
  "upcoming beats past",
);
console.log("continuityLine: 5/5 pass");

// ---- avatar-tone: a person keeps one tint pair everywhere ---------------------
const { avatarTone, avatarInitial } = loadTs("src/utils/avatar-tone.ts");
assert.strictEqual(avatarTone(null), "brand", "no seed falls back to brand");
assert.strictEqual(avatarTone(""), "brand", "empty seed falls back to brand");
assert.strictEqual(avatarTone("card-123"), avatarTone("card-123"), "stable for the same id");
assert.ok(["brand", "positive"].includes(avatarTone("card-123")), "only the two pairs exist");
const tones = new Set(["a", "b", "c", "d", "e", "f"].map((id) => avatarTone(id)));
assert.strictEqual(tones.size, 2, "both pairs are used across ids");
assert.strictEqual(avatarInitial("aanya"), "A");
assert.strictEqual(avatarInitial("  kabir "), "K");
assert.strictEqual(avatarInitial(""), "?");
assert.strictEqual(avatarInitial(null), "?");
assert.strictEqual(avatarInitial("आन्या"), "आ", "Devanagari first letter");
console.log("avatarTone + avatarInitial: 10/10 pass");

// ---- validation: the email check on the sign in screen ------------------------
const { isFullEmail } = loadTs("src/utils/validation.ts");
const emails = [
  ["you@example.com", true],
  ["  you@example.com  ", true],
  ["first.last+tag@sub.example.in", true],
  ["aman@", false],
  ["aman@example", false],
  ["@example.com", false],
  ["aman example@x.com", false],
  ["aman@example.c", false],
  ["", false],
  [null, false],
];
for (const [value, want] of emails) {
  assert.strictEqual(isFullEmail(value), want, `isFullEmail(${JSON.stringify(value)})`);
}
console.log(`isFullEmail: ${emails.length}/${emails.length} pass`);


// ---- Ivory & Cobalt reply flow (spec 5.2 to 5.6, 6.2, 6.3, 9.1) -----------------
const R = loadTs("src/utils/reply-logic.ts");

// What gets sent: pasted blocks become the chat, typed text becomes the note.
const blocks = [
  { text: "Wouldn't you like to know 😏", speaker: "them" },
  { text: "haha maybe", speaker: "me" },
  { text: "line one\n\n  line two  ", speaker: "them" },
];
assert.strictEqual(
  R.quotesToManualText(blocks),
  "Them: Wouldn't you like to know 😏\nMe: haha maybe\nThem: line one\nThem: line two",
);
assert.deepStrictEqual(
  R.buildReplyInput({ typed: "  she went quiet after this ", quotes: blocks.slice(0, 2), situation: null }),
  {
    manual_text: "Them: Wouldn't you like to know 😏\nMe: haha maybe",
    user_note: "Note from me: she went quiet after this",
  },
  "with blocks, typed text goes into the note",
);
assert.deepStrictEqual(
  R.buildReplyInput({ typed: " hey, you free saturday? ", quotes: [], situation: null }),
  { manual_text: "hey, you free saturday?", user_note: undefined },
  "with no blocks, typed text is the chat, as before",
);
assert.deepStrictEqual(
  R.buildReplyInput({ typed: "ok", quotes: [], situation: "Chat went dry", toneHint: "Funnier" }),
  { manual_text: "ok", user_note: "Situation: chat went dry. Tone adjustment: make the reply funnier." },
);
assert.deepStrictEqual(
  R.buildReplyInput({ typed: "", quotes: blocks.slice(0, 1), situation: null }),
  { manual_text: "Them: Wouldn't you like to know 😏", user_note: undefined },
);
console.log("buildReplyInput + quotesToManualText: 5/5 pass");

// The "replying to" quote and the context line.
assert.strictEqual(R.replyingToQuote(blocks.slice(0, 2)), "Wouldn't you like to know 😏", "last Their message block");
assert.strictEqual(R.replyingToQuote(blocks), "line one line two", "one line");
assert.strictEqual(R.replyingToQuote([{ text: "mine", speaker: "me" }]), null, "no Their message block");
assert.strictEqual(R.replyingToQuote([]), null);
assert.strictEqual(R.replyingToQuote([{ text: "x".repeat(200), speaker: "them" }]).length, 90, "clipped");
assert.strictEqual(
  R.replyContextLine({ personName: "Aanya", languageLabel: "Hinglish", quote: "Wouldn't you like to know 😏" }),
  "For Aanya · Hinglish · replying to “Wouldn't you like to know 😏”",
);
assert.strictEqual(R.replyContextLine({ personName: null, languageLabel: "Hindi" }), "Hindi");
assert.strictEqual(R.replyContextLine({ personName: "Kabir", languageLabel: "English" }), "For Kabir · English");
console.log("replyingToQuote + replyContextLine: 8/8 pass");

// Input state (6.2).
const input = (typed, shotCount = 0, quoteCount = 0) => ({ typed, shotCount, quoteCount });
assert.strictEqual(R.isReplyInputEmpty(input("   ")), true);
assert.strictEqual(R.isReplyInputEmpty(input("", 1)), false);
assert.strictEqual(R.isReplyInputEmpty(input("", 0, 1)), false);
assert.strictEqual(R.isReplyInputValid(input("")), false);
assert.strictEqual(R.isReplyInputValid(input(" h i ")), false, "two characters that are not spaces");
assert.strictEqual(R.isReplyInputValid(input("h e y")), true, "three characters that are not spaces");
assert.strictEqual(R.isReplyInputValid(input("", 1)), true, "a screenshot is enough");
assert.strictEqual(R.isReplyInputValid(input("", 0, 1)), true, "a pasted block is enough");
console.log("reply input state: 8/8 pass");

// Which reply is the pick (decision 2).
assert.strictEqual(R.pickIndex(["a", "b", "c"]), 1);
assert.strictEqual(R.pickIndex(["a", "b"]), 1);
assert.strictEqual(R.pickIndex(["a"]), 0);
assert.deepStrictEqual(R.alternativeIndices(["a", "b", "c"]), [0, 2]);
assert.deepStrictEqual(R.alternativeIndices(["a"]), []);
console.log("pickIndex + alternativeIndices: 5/5 pass");

// Allowance chip.
const usage = (count, limit = 10, plan = "free") => ({ daily_generation_count: count, daily_limit: limit, plan });
assert.strictEqual(R.allowanceLabel(usage(0)), "10 left today");
assert.strictEqual(R.allowanceLabel(usage(1)), "9 left today");
assert.strictEqual(R.allowanceLabel(usage(10)), "0 left today");
assert.strictEqual(R.allowanceLabel(usage(14)), "0 left today", "never negative");
assert.strictEqual(R.allowanceLabel(usage(3, 10, "pro")), "Premium");
assert.strictEqual(R.remainingReplies(usage(3, 10, "pro")), Infinity);
assert.strictEqual(R.remainingReplies(usage(4, 12)), 8, "the limit comes from the usage object");
console.log("allowanceLabel + remainingReplies: 7/7 pass");

// Failure mapping (9.1).
const failures = [
  [{ response: { status: 429 } }, "limit"],
  [{ response: { status: 413 } }, "too_large"],
  [{ response: { status: 503 } }, "failed"],
  [{ response: { status: 400 } }, "failed"],
  [{ response: { status: 422 } }, "failed"],
  [{ response: { status: 500 } }, "server"],
  [{ response: { status: 502 } }, "server"],
  [{ code: "ECONNABORTED", message: "timeout of 60000ms exceeded" }, "timeout"],
  [{ code: "ETIMEDOUT" }, "timeout"],
  [{ code: "ERR_NETWORK", message: "Network Error" }, "network"],
  [{ code: "ERR_CANCELED", name: "CanceledError" }, "cancelled"],
  [{ name: "AbortError" }, "cancelled"],
  [null, "network"],
];
for (const [err, want] of failures) {
  assert.strictEqual(R.classifyGenerationError(err), want, `classify ${JSON.stringify(err)}`);
}
// Rule 7: only a failure the server reports may say nothing was used.
for (const kind of ["network", "timeout", "server", "failed"]) {
  const banner = R.GENERATION_BANNERS[kind];
  for (const text of [banner.body, banner.bodyOnReplies]) {
    const says = /Nothing was used from your daily replies/.test(text);
    assert.strictEqual(says, kind === "failed", `"Nothing was used" only on a reported failure (${kind})`);
  }
  // On Your replies the composer is empty, so nothing may say the message is there.
  assert.ok(!/message is (still here|saved)/.test(banner.bodyOnReplies), `no message claim on replies (${kind})`);
  assert.ok(banner.body.includes(banner.bodyOnReplies), `same wording in both places (${kind})`);
}
assert.strictEqual(R.failureReason("limit"), "limit");
assert.strictEqual(R.failureReason("network"), "network");
assert.strictEqual(R.failureReason("timeout"), "network");
assert.strictEqual(R.failureReason("server"), "other");
console.log(`classifyGenerationError: ${failures.length}/${failures.length} pass, banners and reasons: 8/8 pass`);

// Insight.
assert.strictEqual(R.safeInsight(null), null);
assert.strictEqual(R.safeInsight({ temperature: "hot", noticing: [], whats_going_on: "x", wingman_advice: "y" }), null);
assert.strictEqual(R.safeInsight({ temperature: "warm", noticing: [], whats_going_on: " ", wingman_advice: "y" }), null);
assert.deepStrictEqual(
  R.safeInsight({ temperature: "warm", noticing: ["a", "", "b", "c", "d"], whats_going_on: "x", wingman_advice: "y" }).noticing,
  ["a", "b", "c"],
);
assert.strictEqual(R.joinSentences(["Short and teasing", "It ends with a question?", " "]), "Short and teasing. It ends with a question?");
assert.strictEqual(R.stripEllipsis("Reading your draft…"), "Reading your draft");
assert.strictEqual(R.stripEllipsis("Reading the room..."), "Reading the room");
assert.strictEqual(R.buildGenerationStages("Aanya")[1], "Checking what you told me about Aanya");
assert.strictEqual(R.buildGenerationStages(null)[0], "Reading the conversation");
console.log("safeInsight, joinSentences, stages: 9/9 pass");

// People on Reply home.
assert.strictEqual(R.pronounFor("Women"), "her");
assert.strictEqual(R.pronounFor("Men"), "him");
assert.strictEqual(R.pronounFor("Everyone"), "them");
assert.strictEqual(R.pronounFor(undefined), "them");
assert.strictEqual(R.stageLine({ relationship_stage: "Talking stage", stage: "Old", stage_duration: "3 weeks" }), "Talking stage · 3 weeks");
assert.strictEqual(R.stageLine({ stage: "College friend" }), "College friend", "falls back to stage");
assert.strictEqual(R.stageLine({}), "");
const person = (over) => ({ id: "p1", nickname: "Aanya", relationship_stage: "Talking stage", ...over });
assert.strictEqual(
  R.lastConversationLine(person({ timeline: [{ title: "First chat" }, { title: "Saturday chai" }, { title: "Trip", upcoming: true }] })),
  "Last conversation: Saturday chai",
);
assert.strictEqual(
  R.lastConversationLine(person({ timeline: [{ title: "Saturday chai" }, { title: R.SENT_REPLY_TITLE }] })),
  "Last conversation: Saturday chai",
  "a saved reply is not a conversation title",
);
assert.strictEqual(R.lastConversationLine(person({ timeline: [] })), "Talking stage", "no timeline: the stage line");
const people = [
  { id: "a", nickname: "A", created_at: "2026-01-01" },
  { id: "b", nickname: "B", created_at: "2026-03-01" },
];
assert.strictEqual(R.recentPerson(people, "a").id, "a", "the last person used");
assert.strictEqual(R.recentPerson(people, "gone").id, "b", "falls back to the newest card");
assert.strictEqual(R.recentPerson([], "a"), null);
const top = (over) =>
  R.homeTopBlock({ hasInput: false, hasRealReply: true, personSelected: false, hasRecentPerson: true, personDismissed: false, ...over });
assert.strictEqual(top({ hasInput: true }), "none");
assert.strictEqual(top({ hasRealReply: false }), "example");
assert.strictEqual(top({ hasInput: true, hasRealReply: false }), "none", "input wins over the example");
assert.strictEqual(top({}), "pickup");
assert.strictEqual(top({ personSelected: true }), "chips");
assert.strictEqual(top({ hasRecentPerson: false }), "chips");
assert.strictEqual(top({ personDismissed: true }), "chips");
assert.strictEqual(top({ hasInput: true, situationSelected: true }), "chips", "a selected chip stays visible");
assert.strictEqual(top({ hasRealReply: false, situationSelected: true }), "chips");
console.log("pronoun, stage line, pick up line, recent person, top block: 22/22 pass");

// Pending guesses: on the phone only, at most 3 per person, dropped after 14 days.
const nowG = new Date("2026-12-07T10:00:00Z");
const daysAgo = (n) => new Date(nowG.getTime() - n * 86400000).toISOString();
const guesses = [
  { text: "Likes chai", kind: "like", at: daysAgo(1) },
  { text: "Hates calls", kind: "avoid", at: daysAgo(15) },
  { text: "likes chai ", kind: "like", at: daysAgo(3) },
  { text: "Birthday in August", kind: "date", at: daysAgo(13) },
  { text: "Runs on Sundays", kind: "like", at: daysAgo(2) },
  { text: "Loves indie cafes", kind: "like", at: daysAgo(4) },
];
const pruned = R.prunePendingGuesses(guesses, nowG);
assert.deepStrictEqual(pruned.map((g) => g.text), ["Likes chai", "Runs on Sundays", "Loves indie cafes"]);
const added = R.addPendingGuesses(
  [{ text: "Likes chai", kind: "like", at: daysAgo(1) }],
  [{ text: "likes chai", kind: "like" }, { text: "Has a dog", kind: "like" }, { text: "Vegetarian", kind: "like" }, { text: " ", kind: "like" }],
  [{ text: "vegetarian" }],
  nowG,
);
assert.deepStrictEqual(added.map((g) => g.text), ["Has a dog", "Likes chai"], "skips saved facts and repeats");
assert.strictEqual(R.addPendingGuesses([], [], [], nowG).length, 0);
console.log("pending guesses: 3/3 pass");

// ---- Ask Lovli (spec 5.7, decisions 8 and 9) -------------------------------------
const A = loadTs("src/utils/ask-logic.ts");

assert.strictEqual(A.conversationTitle("  Am I\n overthinking   this?  "), "Am I overthinking this?");
assert.strictEqual(A.conversationTitle("x".repeat(200)).length, 80, "clipped to one short line");

const msgs = [
  { id: "1", role: "user", text: "She replied after 2 days" },
  { id: "2", role: "lovli", text: "A little, and that's normal.\n\nOne short reply isn't a pattern." },
  { id: "3", role: "user", text: "Should I ask her out?", failed: true },
  { id: "4", role: "user", text: "Or wait?" },
];
assert.deepStrictEqual(
  A.historyFor(msgs),
  [
    { role: "user", text: "She replied after 2 days" },
    { role: "lovli", text: "A little, and that's normal.\n\nOne short reply isn't a pattern." },
    { role: "user", text: "Or wait?" },
  ],
  "a failed message is never sent as history",
);
assert.strictEqual(A.historyFor(msgs, "4").length, 2, "the message being retried is left out");
assert.deepStrictEqual(A.splitParagraphs(msgs[1].text), ["A little, and that's normal.", "One short reply isn't a pattern."]);
assert.strictEqual(A.latestAnswerId(msgs), "2", "the pill stays under the latest answer after a failed message");
assert.strictEqual(A.latestAnswerId(msgs.slice(0, 1)), null, "no pill before Lovli has answered");
console.log("ask: title, history, paragraphs, latest answer: 6/6 pass");

const nowA = new Date(2026, 11, 7, 15, 0, 0); // 7 Dec 2026, 3pm local
const at = (y, m, d, h = 12) => new Date(y, m, d, h).toISOString();
const days = [
  [at(2026, 11, 7, 1), "Today"],
  [at(2026, 11, 6, 23), "Yesterday"],
  [at(2026, 11, 4), "3 days ago"],
  [at(2026, 11, 1), "6 days ago"],
  [at(2026, 10, 30), "Last week"],
  [at(2026, 10, 22), "2 weeks ago"],
  [at(2026, 10, 1), "Last month"],
  [at(2026, 8, 1), "3 months ago"],
  [at(2026, 11, 9), ""],
  [null, ""],
  ["not a date", ""],
];
for (const [iso, want] of days) assert.strictEqual(A.relativeDayLabel(iso, nowA), want, `relativeDayLabel(${iso})`);
assert.strictEqual(A.conversationSubtitle("Aanya", at(2026, 11, 7), nowA), "About Aanya · Today");
assert.strictEqual(A.conversationSubtitle(null, at(2026, 10, 30), nowA), "No one in particular · Last week");
assert.strictEqual(A.conversationSubtitle(null, null, nowA), "No one in particular", "no date when it is not known");
console.log(`ask: relativeDayLabel ${days.length}/${days.length} pass, subtitle 3/3 pass`);

const conv = (id, updatedAt, messages = []) => ({ id, title: id, personId: null, messages, createdAt: updatedAt, updatedAt });
assert.deepStrictEqual(
  A.sortConversations([conv("old", at(2026, 10, 1)), conv("unknown", null), conv("new", at(2026, 11, 7))]).map((c) => c.id),
  ["new", "old", "unknown"],
);
const serverTurns = [
  { role: "user", text: "She replied after 2 days" },
  { role: "lovli", text: "A little, and that's normal." },
];
const local = [
  conv("a", at(2026, 11, 1), [{ id: "x", role: "lovli", text: "Something else entirely." }]),
  conv("b", at(2026, 11, 5), [
    { id: "y", role: "user", text: "She replied after 2 days" },
    { id: "z", role: "lovli", text: " A little, and that's normal. " },
    { id: "w", role: "user", text: "ok", failed: true },
  ]),
];
assert.strictEqual(A.findServerConversation(local, serverTurns), "b", "matched by Lovli's last answer");
assert.strictEqual(A.findServerConversation(local.slice(0, 1), serverTurns), null, "the phone does not have it");
assert.strictEqual(A.findServerConversation(local, []), null);
const restored = A.conversationFromServer(serverTurns, "r1");
assert.strictEqual(restored.title, "She replied after 2 days");
assert.strictEqual(restored.messages.length, 2);
assert.strictEqual(restored.personId, null);
assert.strictEqual(restored.updatedAt, null, "no invented date for a restored conversation");
assert.strictEqual(A.findServerConversation([restored], serverTurns), "r1", "a restored conversation is found again, never added twice");
const legacy = A.conversationFromLegacy(
  [{ id: "m1", role: "user", text: "hi" }, { role: "lovli", text: "hey" }, { role: "system", text: "x" }, { role: "user", text: "  " }],
  "l1",
);
assert.strictEqual(legacy.title, "hi");
assert.deepStrictEqual(legacy.messages.map((m) => m.id), ["m1", "l1-legacy-1"]);
assert.strictEqual(A.conversationFromLegacy([], "l2"), null);
assert.strictEqual(A.conversationFromLegacy("nope", "l3"), null);
console.log("ask: sort, server thread matching, restore, legacy thread: 13/13 pass");

// ---- The session check at launch: only a 401 signs anyone out -------------------
const { sessionCheckFailure } = loadTs("src/utils/session-logic.ts");
const sessionCases = [
  // [what failed, the error as axios shapes it, expected]
  ["the server answers 401", { response: { status: 401 } }, "refused"],
  ["401 for an account that is gone", { response: { status: 401, data: { detail: "Account not found" } } }, "refused"],
  ["no connection (no response at all)", { message: "Network Error", code: "ERR_NETWORK" }, "unreachable"],
  ["a timeout", { message: "timeout of 60000ms exceeded", code: "ECONNABORTED" }, "unreachable"],
  ["a server error", { response: { status: 500 } }, "unreachable"],
  ["a gateway error", { response: { status: 502 } }, "unreachable"],
  ["the server is busy", { response: { status: 503 } }, "unreachable"],
  ["403", { response: { status: 403 } }, "unreachable"],
  ["404", { response: { status: 404 } }, "unreachable"],
  ["429", { response: { status: 429 } }, "unreachable"],
  ["a 401 written as text is not a 401", { response: { status: "401" } }, "unreachable"],
  ["a thrown string", "boom", "unreachable"],
  ["nothing at all", undefined, "unreachable"],
  ["null", null, "unreachable"],
];
for (const [what, err, expected] of sessionCases) {
  assert.strictEqual(sessionCheckFailure(err), expected, `session check: ${what}`);
}
console.log(`session check at launch: ${sessionCases.length}/${sessionCases.length} pass`);
