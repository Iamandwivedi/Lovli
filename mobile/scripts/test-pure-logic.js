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
  // A pure module may import another pure module through the "@/" alias.
  const requireFrom = (id) => (id.startsWith("@/") ? loadTs(`${id.slice(2)}.ts`) : require(id));
  new Function("module", "exports", "require", code)(module, module.exports, requireFrom);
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
assert.strictEqual(R.pronounFor, undefined, "no pronouns: Lovli's own strings use the name");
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
assert.strictEqual(
  R.lastConversationLine(person({ timeline: [{ title: "Saturday chai" }, { title: "Decode the chat" }, { title: "Red flag check saved" }] })),
  "Last conversation: Saturday chai",
  "a result saved from a tool is not a conversation",
);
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
console.log("no pronoun, stage line, pick up line, recent person, top block: 20/20 pass");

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
const { sessionCheckFailure, holdingBanner, LAUNCH_CHECK_TIMEOUT_MS } = loadTs("src/utils/session-logic.ts");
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
// While it holds: "You're offline" only with no connection.
assert.deepStrictEqual(holdingBanner(false), { variant: "caution", title: "You're offline", body: "I'll be ready when you're back." });
assert.deepStrictEqual(holdingBanner(true), { variant: "error", title: "Something went wrong", body: "It's on our side, not yours." });
assert.strictEqual(LAUNCH_CHECK_TIMEOUT_MS, 10000, "the launch check waits 10 seconds, not 60");
console.log("holding banner and launch timeout: 3/3 pass");

// ---- People (5.8, decision 21) ----------------------------------------------------
{
const P = loadTs("src/utils/people-logic.ts");

// Birthday: what can be typed
const bdayCases = [
  ["9 August", { day: 9, month: 8 }],
  ["9 Aug", { day: 9, month: 8 }],
  ["Aug 9", { day: 9, month: 8 }],
  ["9th of August", { day: 9, month: 8 }],
  ["August 9th, 1999", { day: 9, month: 8 }],
  ["9/8", { day: 9, month: 8 }],
  ["09-08", { day: 9, month: 8 }],
  ["9.8.1999", { day: 9, month: 8 }],
  ["8/15", { day: 15, month: 8 }], // only the other order is a date
  ["29 feb", { day: 29, month: 2 }],
  ["31 December", { day: 31, month: 12 }],
  ["", null],
  ["August", null],
  ["9", null],
  ["31 June", null],
  ["30 February", null],
  ["32 August", null],
  ["13/13", null],
  ["9 8 7", null],
  ["next week", null],
  ["9 Ma", null], // March or May: not enough to tell
];
for (const [typed, expected] of bdayCases) {
  assert.deepStrictEqual(P.parseBirthday(typed), expected, `parseBirthday(${JSON.stringify(typed)})`);
}
assert.strictEqual(P.formatDayMonth({ day: 9, month: 8 }), "9 August");

// Birthday: the next real date
const june10 = new Date(2026, 5, 10, 12, 0, 0);
assert.strictEqual(P.nextOccurrence({ day: 9, month: 8 }, june10), "2026-08-09", "later this year");
assert.strictEqual(P.nextOccurrence({ day: 10, month: 6 }, june10), "2026-06-10", "today counts");
assert.strictEqual(P.nextOccurrence({ day: 9, month: 6 }, june10), "2027-06-09", "passed: next year");
assert.strictEqual(P.nextOccurrence({ day: 29, month: 2 }, june10), "2027-02-28", "29 February in a short year");
assert.strictEqual(P.nextOccurrence({ day: 29, month: 2 }, new Date(2027, 11, 1)), "2028-02-29", "and in a leap year");

// Birthday: the timeline entry
const entry = P.birthdayEntry({ day: 9, month: 8 }, june10);
assert.deepStrictEqual(entry, { title: "Birthday", date_label: "9 August", date: "2026-08-09", detail: null, upcoming: true });
const moment = { title: "First coffee date", date_label: "21 June", detail: "Blue Tokai", upcoming: false };
const withB = P.withBirthday([moment], { day: 9, month: 8 }, june10);
assert.deepStrictEqual(withB, [moment, entry], "added after the moments");
assert.deepStrictEqual(P.withBirthday(withB, { day: 1, month: 1 }, june10).length, 2, "replaced, not added twice");
assert.deepStrictEqual(P.withBirthday(withB, null, june10), [moment], "removed");
assert.strictEqual(P.birthdayText({ timeline: withB }), "9 August");
assert.strictEqual(P.birthdayText({ timeline: [moment] }), "");
assert.strictEqual(P.birthdayText({ timeline: [{ title: "birthday ", date: "2026-08-09", upcoming: true }] }), "9 August", "read from the date when there is no label");
assert.strictEqual(P.birthdayText({ timeline: [{ title: "Her friend's birthday party", date_label: "1 May" }] }), "", "only an entry titled Birthday");

// Birthday: rolling forward once it has passed
assert.strictEqual(P.rolledTimeline(withB, june10), null, "still ahead: nothing to do");
assert.strictEqual(P.rolledTimeline([moment], june10), null, "no birthday: nothing to do");
const afterIt = new Date(2026, 7, 10, 9, 0, 0);
const rolled = P.rolledTimeline(withB, afterIt);
assert.strictEqual(rolled[1].date, "2027-08-09", "moves to next year");
assert.strictEqual(rolled[1].date_label, "9 August");
assert.deepStrictEqual(rolled[0], moment, "other moments untouched");
assert.strictEqual(P.rolledTimeline(withB, new Date(2026, 7, 9, 23, 0, 0)), null, "on the day itself it stays");
console.log(`people: birthday parsing ${bdayCases.length}/${bdayCases.length} pass, next date 5/5, timeline entry 8/8, rolling 6/6`);

// The list card and the profile
const aanya = {
  id: "a", nickname: "Aanya", relationship_stage: "Talking stage", stage_duration: "3 weeks",
  where_met: "Hinge", city: "Mumbai", timeline: withB,
  facts: [
    { text: "Loves chai", kind: "like" },
    { text: "Talking about her ex", kind: "avoid" },
    { text: "Anniversary 2 March", kind: "date" },
    { text: "Has a golden retriever called Simba", kind: "like" },
  ],
};
assert.deepStrictEqual(P.personPills(aanya), [
  { icon: "calendar", text: "Birthday: 9 August" },
  { icon: "heart", text: "Loves chai" },
  { icon: "calendar", text: "Anniversary 2 March" },
], "birthday first, things to avoid left out, three at most");
assert.deepStrictEqual(P.personPills({ id: "k", nickname: "Kabir" }), []);
assert.strictEqual(P.lastChatLine(new Date(2026, 5, 8, 9).toISOString(), june10), "Last chat with Lovli: 2 days ago");
assert.strictEqual(P.lastChatLine(june10.toISOString(), june10), "Last chat with Lovli: today");
assert.strictEqual(P.lastChatLine(undefined, june10), "", "hidden when the phone has no time for it");
assert.deepStrictEqual(
  P.aboutRows(aanya),
  [{ title: "How you met", value: "Hinge" }, { title: "Aanya's birthday", value: "9 August" }],
  "the value is the typed text",
);
assert.deepStrictEqual(P.aboutRows({ ...aanya, where_met: "At Riya's wedding in Pune", timeline: [] }), [{ title: "How you met", value: "At Riya's wedding in Pune" }]);
assert.deepStrictEqual(
  P.aboutRows({ id: "k", nickname: "Kabir", platform: "Bumble", city: "Pune" }),
  [{ title: "How you met", value: "Bumble · Pune" }],
  "an older card with nothing typed shows what it was saved with",
);
assert.deepStrictEqual(P.aboutRows({ id: "k", nickname: "Kabir" }), [], "no rows without data");
assert.strictEqual(P.aboutHeading("Aanya"), "About Aanya");
assert.strictEqual(P.deletePersonBody("Aanya"), "This removes Aanya's notes and timeline. Your past replies stay in history. This can't be undone.");
assert.strictEqual(P.birthdayTitle("Aanya"), "Aanya's birthday");
assert.strictEqual(P.momentTitle(entry, "Aanya"), "Aanya's birthday", "the birthday moment carries the name");
assert.strictEqual(P.momentTitle(moment, "Aanya"), "First coffee date", "other moments read as saved");
for (const said of [P.aboutHeading("Aanya"), P.deletePersonBody("Aanya"), P.birthdayTitle("Aanya")]) {
  assert.ok(!/\b(her|him|his|them|their|she|he|they)\b/i.test(said), `no pronoun in "${said}"`);
}
assert.strictEqual(P.factRowText({ text: "Talking about her ex", kind: "avoid" }), "Avoid: Talking about her ex");
assert.strictEqual(P.timelineLine({ title: "Matched", date_label: "12 June" }), "12 June");
assert.strictEqual(P.timelineLine(moment), "21 June · Blue Tokai");
assert.strictEqual(P.timelineLine(entry), "Coming up · 9 August");
assert.deepStrictEqual(P.orderedTimeline([entry, moment]), [moment, entry], "what is coming up goes last");
console.log("people: pills, last chat, about rows, names not pronouns, timeline: 22/22 pass");

// The form
assert.deepStrictEqual(P.stageChoices(""), ["Just matched", "Talking stage", "Dating", "It's complicated"]);
assert.deepStrictEqual(P.stageChoices("dating").length, 4, "a known stage adds no chip");
assert.deepStrictEqual(P.stageChoices("Texting")[4], "Texting", "an older stage gets its own chip");
assert.strictEqual(P.personFormProblem({ ...P.EMPTY_PERSON_FORM }), "name");
assert.strictEqual(P.personFormProblem({ ...P.EMPTY_PERSON_FORM, name: "Riya", birthday: "soon" }), "birthday");
assert.strictEqual(P.personFormProblem({ ...P.EMPTY_PERSON_FORM, name: "Riya", birthday: "9 aug" }), null);
assert.deepStrictEqual(P.newPersonBody({ ...P.EMPTY_PERSON_FORM, name: " Riya " }, june10), { nickname: "Riya" }, "only what was typed is sent");
assert.deepStrictEqual(
  P.newPersonBody({ name: "Riya", stage: "Dating", whereMet: "College", birthday: "9 aug", notes: "Likes long walks" }, june10),
  { nickname: "Riya", relationship_stage: "Dating", where_met: "College", notes: "Likes long walks", timeline: [entry] },
);
const older = {
  id: "o", nickname: "Meera", stage: "Talking", stage_duration: "3 weeks", where_met: "Bumble",
  likes: "Filter coffee", dislikes: "Small talk", communication_style: "Dry humour", inside_jokes: "The auto ride",
  important_dates: "Exam in May", best_approach: "Be direct", boundaries: "No late calls", goal: "A second date",
  notes: "Works late", timeline: [moment],
};
// An older card: its eight older fields open gathered into Notes.
const hidden = ["likes", "dislikes", "communication_style", "inside_jokes", "important_dates", "best_approach", "boundaries", "goal"];
const gathered = [
  "Works late",
  "Likes: Filter coffee",
  "Dislikes: Small talk",
  "How they talk: Dry humour",
  "Inside jokes: The auto ride",
  "Important dates: Exam in May",
  "What works: Be direct",
  "Boundaries: No late calls",
  "Goal: A second date",
].join("\n");
const cleared = Object.fromEntries(hidden.map((field) => [field, ""]));
const same = P.formFromCard(older);
assert.deepStrictEqual(same, { name: "Meera", stage: "Talking", whereMet: "Bumble", birthday: "", notes: gathered });
assert.deepStrictEqual(P.olderFieldsOf(older), hidden);
assert.deepStrictEqual(
  P.personPatch(older, same, june10),
  { notes: gathered, ...cleared },
  "saving an older card as it opened writes Notes and empties the older fields",
);
assert.deepStrictEqual(
  P.personPatch(older, { ...same, notes: "Works late\nLikes: Filter coffee, and long walks" }, june10),
  { notes: "Works late\nLikes: Filter coffee, and long walks", ...cleared },
  "what is saved is what Notes said, and a deleted line is gone",
);
assert.deepStrictEqual(
  P.personPatch(older, { ...same, notes: "Works late" }, june10),
  cleared,
  "every older line removed: the fields are still emptied",
);
const bigEdit = P.personPatch(older, { name: "Meera K", stage: "Dating", whereMet: "", birthday: "1 jan", notes: "" }, june10);
assert.deepStrictEqual(bigEdit, {
  nickname: "Meera K",
  relationship_stage: "Dating",
  stage: "",
  stage_duration: "",
  where_met: "",
  notes: "",
  ...cleared,
  timeline: [moment, P.birthdayEntry({ day: 1, month: 1 }, june10)],
});
assert.deepStrictEqual(
  P.personPatch(older, { ...same, stage: "" }, june10),
  { relationship_stage: "", stage: "", stage_duration: "", notes: gathered, ...cleared },
  "clearing the stage clears the older stage fields with it",
);
// The three other older fields (9.1, decided after Phase 6).
const placed = { id: "q", nickname: "Tara", platform: " Hinge ", city: "Mumbai", current_situation: "Texting daily", notes: "Vegetarian" };
assert.deepStrictEqual(
  P.formFromCard(placed),
  { name: "Tara", stage: "", whereMet: "Hinge, Mumbai", birthday: "", notes: "Vegetarian\nWhere things are: Texting daily" },
  "nothing typed for how they met: the platform and the city answer it",
);
assert.deepStrictEqual(
  P.personPatch(placed, P.formFromCard(placed), june10),
  { where_met: "Hinge, Mumbai", notes: "Vegetarian\nWhere things are: Texting daily", current_situation: "", platform: "", city: "" },
  "saving writes both fields and empties all three",
);
assert.strictEqual(P.formFromCard({ id: "q", nickname: "Tara", city: "Pune" }).whereMet, "Pune", "one of the two is enough");
const answered = { ...placed, where_met: "At a wedding" };
assert.deepStrictEqual(
  P.formFromCard(answered),
  { name: "Tara", stage: "", whereMet: "At a wedding", birthday: "", notes: "Vegetarian\nWhere things are: Texting daily\nPlatform: Hinge\nCity: Mumbai" },
  "how they met is already answered: the platform and the city become notes",
);
assert.deepStrictEqual(
  P.personPatch(answered, P.formFromCard(answered), june10),
  { notes: "Vegetarian\nWhere things are: Texting daily\nPlatform: Hinge\nCity: Mumbai", current_situation: "", platform: "", city: "" },
  "what was typed for how they met is left as it is",
);
assert.deepStrictEqual(
  P.personPatch(placed, { ...P.formFromCard(placed), whereMet: "" }, june10),
  { notes: "Vegetarian\nWhere things are: Texting daily", current_situation: "", platform: "", city: "" },
  "the prefilled answer was deleted: nothing is written there, and the older fields still go",
);
assert.deepStrictEqual(P.olderFieldsOf(placed), ["current_situation", "platform", "city"]);

// Only some older fields, and no notes yet.
const partial = { id: "p", nickname: "Ira", likes: " Chai ", boundaries: "", goal: "Take it slow" };
assert.strictEqual(P.formFromCard(partial).notes, "Likes: Chai\nGoal: Take it slow", "only the fields that have something");
assert.deepStrictEqual(P.personPatch(partial, P.formFromCard(partial), june10), { notes: "Likes: Chai\nGoal: Take it slow", likes: "", goal: "" });
// A card made in this version has none: nothing is gathered and nothing extra is sent.
const made = { ...aanya, city: undefined }; // the form in this version never saves a city
assert.strictEqual(P.formFromCard(made).notes, "");
assert.deepStrictEqual(P.personPatch(made, P.formFromCard(made), june10), {}, "nothing changed: nothing is sent");
assert.deepStrictEqual(P.personPatch(made, { ...P.formFromCard(made), birthday: "" }, june10), { timeline: [moment] }, "an emptied birthday is removed");
assert.deepStrictEqual(P.personPatch(made, { ...P.formFromCard(made), birthday: "09/08" }, june10), {}, "the same birthday typed another way changes nothing");
assert.deepStrictEqual(P.personPatch(made, { ...P.formFromCard(made), name: "  " }, june10), {}, "an empty name is never sent");
console.log("people: stage chips, form checks, new person body, older fields into Notes, edit patch: 29/29 pass");
}

// ---- More tools (5.9, decisions 10 and 11) -------------------------------------------
{
const T = loadTs("src/utils/tool-logic.ts");
const { TOOLS, TOOL_ORDER, isToolId, toolHref } = loadTs("src/constants/tools.ts");
const RL = loadTs("src/utils/reply-logic.ts");

// The six tools, in the order drawn, with the copy from the spec.
const drawn = [
  // [id, title, line, intro, button, placeholder, icon]
  ["decode", "Decode the chat", "Understand the conversation.", "Show me the chat and I'll tell you what I see in it.", "Decode it", null, "search"],
  ["first_message", "First message", "Start with confidence.", "Tell me about them and I'll help you start.", "Write it", "Paste their profile or tell me about them...", "pen-line"],
  ["red_flag_check", "Red flag check", "Spot unhealthy patterns.", "Tell me what happened and I'll tell you what I see.", "Check it", "Paste the chat or tell me what happened...", "flag"],
  ["what_should_i_do", "Plan a date", "Make your next move.", "Tell me where things are and I'll help you plan the next step.", "Plan it", "Paste the chat or tell me where things are...", "calendar"],
  ["glow_up_reply", "Improve my text", "Make your draft sound better.", "Paste your draft. I'll keep your voice and make it land better.", "Improve it", "Paste the text you want to send...", "pencil"],
  ["settle_the_fight", "Resolve a conflict", "Find the right words.", "Show me what happened and I'll help you find the words.", "Help me fix it", "Paste the chat or tell me what happened...", "handshake"],
];
assert.deepStrictEqual([...TOOL_ORDER], drawn.map((d) => d[0]), "six tools, in the order drawn");
for (const [id, title, line, intro, button, placeholder, icon] of drawn) {
  const tool = TOOLS[id];
  assert.deepStrictEqual(
    [tool.id, tool.title, tool.line, tool.intro, tool.button, tool.placeholder, tool.icon],
    [id, title, line, intro, button, placeholder, icon],
    `the copy for ${title}`,
  );
  assert.ok(!/[–—\u{1F6A9}]| - /u.test([title, line, intro, button, placeholder || "", ...tool.stages].join(" ")), `${title}: no dashes, no flag emoji`);
}
assert.strictEqual(toolHref("decode"), "/decode");
assert.strictEqual(toolHref("glow_up_reply"), "/feature/glow_up_reply", "the link from Reply home still works");
assert.ok(isToolId("first_message"));
for (const gone of ["the_other_side", "fair_verdict", "breakup_clarity", "", undefined, "toString"]) {
  assert.ok(!isToolId(gone), `${String(gone)} is not a tool`);
}
console.log(`tools: the six tools and their copy: ${1 + drawn.length * 2 + 3 + 6}/${1 + drawn.length * 2 + 3 + 6} pass`);

// What gets sent
const them = { text: "haha nice\ndekhte hain, thoda busy hoon", speaker: "them" };
const me = { text: "so... Saturday?", speaker: "me" };
assert.strictEqual(T.toolChatText("  She went quiet after this  ", []), "She went quiet after this", "typed text alone is the chat");
assert.strictEqual(
  T.toolChatText("she seems off", [them, me]),
  "Them: haha nice\nThem: dekhte hain, thoda busy hoon\nMe: so... Saturday?\n\nNote from me: she seems off",
  "pasted blocks are the chat and what was typed is a note about it",
);
assert.strictEqual(T.toolChatText("", [me]), "Me: so... Saturday?");
assert.deepStrictEqual(T.toolRequest("decode", { typed: "hi there", quotes: [] }), { manual_text: "hi there" });
assert.deepStrictEqual(T.toolRequest("red_flag_check", { typed: "", quotes: [them] }), { manual_text: "Them: haha nice\nThem: dekhte hain, thoda busy hoon" });
assert.deepStrictEqual(
  T.toolRequest("what_should_i_do", { typed: "Two weeks of texting", quotes: [] }),
  { manual_text: "Two weeks of texting", text_secondary: "Plan a date" },
  "Plan a date sends the goal with what was typed",
);
assert.deepStrictEqual(
  T.toolRequest("glow_up_reply", { typed: "wanna get chai??", quotes: [] }),
  { draft_text: "wanna get chai??" },
  "Improve my text: what was typed is the draft",
);
assert.deepStrictEqual(
  T.toolRequest("glow_up_reply", { typed: "or coffee", quotes: [me, them] }),
  { draft_text: "so... Saturday?\nor coffee", manual_text: "Them: haha nice\nThem: dekhte hain, thoda busy hoon" },
  "my pasted text joins the draft, their message is the chat it answers",
);
assert.strictEqual(RL.buildUserNote(T.FIRST_MESSAGE_SITUATION, ""), "Situation: first message to someone new.", "decision 10, word for word");
console.log("tools: what gets sent: 9/9 pass");

// When the main button is on, and what the composer says
const st = (typed, quotes = [], shotCount = 0) => ({ typed, quotes, shotCount });
assert.strictEqual(T.toolInputValid("decode", st("")), false);
assert.strictEqual(T.toolInputValid("decode", st("hi")), false, "fewer than three characters");
assert.strictEqual(T.toolInputValid("decode", st("h e y")), true);
assert.strictEqual(T.toolInputValid("decode", st("", [], 1)), true, "a screenshot is enough");
assert.strictEqual(T.toolInputValid("settle_the_fight", st("", [them])), true, "a pasted block is enough");
assert.strictEqual(T.toolInputValid("glow_up_reply", st("", [], 1)), false, "a screenshot is not a draft");
assert.strictEqual(T.toolInputValid("glow_up_reply", st("", [them])), false, "their message is not a draft");
assert.strictEqual(T.toolInputValid("glow_up_reply", st("", [me])), true, "my pasted text is the draft");
assert.strictEqual(T.toolInputValid("glow_up_reply", st("chai?")), true);
assert.strictEqual(T.toolInputHint("decode", st("hi"), false), null, "nothing is said while typing");
assert.strictEqual(T.toolInputHint("decode", st("hi"), true), T.GIVE_ME_MORE);
assert.strictEqual(T.toolInputHint("decode", st(""), true), null, "an empty field is not an error");
assert.strictEqual(T.toolInputHint("decode", st("hey there"), true), null);
assert.strictEqual(T.toolInputHint("glow_up_reply", st("", [], 1), false), T.NEED_OWN_TEXT, "said at once: the button would stay off with no reason");
assert.strictEqual(T.toolInputHint("glow_up_reply", st("", [them]), false), T.NEED_OWN_TEXT);
assert.strictEqual(T.toolInputHint("glow_up_reply", st("ok"), false), null);
assert.strictEqual(T.toolInputHint("glow_up_reply", st("ok"), true), T.NEED_OWN_TEXT);
assert.strictEqual(T.toolInputHint("glow_up_reply", st("okay then"), true), null);
console.log("tools: input checks: 18/18 pass");

// Status labels while it runs
assert.deepStrictEqual(T.toolStages("decode"), ["Reading the chat", "Looking at both sides", "Putting it into words"]);
assert.deepStrictEqual(
  T.toolStages("decode", "Aanya"),
  ["Reading the chat", "Checking what you told me about Aanya", "Looking at both sides", "Putting it into words"],
  "the notes step shows only when notes are sent",
);
assert.deepStrictEqual(
  T.toolStages("first_message"),
  ["Reading what you told me", "Finding a way in", "Writing your opener"],
  "First message has its own labels on the Writing screen",
);
assert.deepStrictEqual(T.toolStages("first_message", "Aanya"), T.toolStages("first_message"), "and no notes step: its first label already says it");
for (const id of TOOL_ORDER) assert.ok(T.toolStages(id).length >= 3, `${id} has status labels`);
console.log("tools: status labels: 10/10 pass");

// Headings of the result
assert.deepStrictEqual(T.resultHeadings("decode"), { read: "Overall read", good: "Good signs" });
assert.deepStrictEqual(T.resultHeadings("red_flag_check"), { read: "Overall read", good: "Good signs" });
assert.deepStrictEqual(T.resultHeadings("glow_up_reply"), { read: "What I changed", good: "Why it works better" }, "Improve my text has its own");
console.log("tools: result headings: 3/3 pass");

// Decode: the drawn result
const decoded = {
  vibe_label: "Mixed signals",
  vibe_headline: " Mixed, leaning open. ",
  positive_signs: ["She didn't say no.", " ", "She gave a reason."],
  watch_outs: ["No counter-plan yet."],
  whats_really_going_on: "She is busy and unsure.",
  next_move: { wingman: "Make it easy to say yes.", likely_outcome: "She will probably pick a day." },
};
const dv = T.decodeView(decoded, "Aanya");
assert.deepStrictEqual(dv, {
  headline: "Mixed, leaning open.",
  meter: 1,
  caption: "Based on this chat only. I can't know what Aanya is thinking.",
  good: ["She didn't say no.", "She gave a reason."],
  watch: ["No counter-plan yet."],
  also: [],
  next: ["Make it easy to say yes."],
  replies: [],
});
assert.ok(!JSON.stringify(dv).includes("busy and unsure") && !JSON.stringify(dv).includes("pick a day"), "the two undrawn fields are left out");
assert.strictEqual(T.decodeView(decoded, null).caption, "Based on this chat only. I can't know what they're thinking.", "nobody selected");
assert.strictEqual(T.decodeView(decoded, "  ").caption, "Based on this chat only. I can't know what they're thinking.");
assert.ok(!/\b(she|her|he|him|his)\b/i.test(T.toolCaption("Aanya")), "the name, never a pronoun");
assert.deepStrictEqual(
  ["Not into it", "Mixed signals", "Leaning interested", "72%"].map((label) => T.decodeView({ ...decoded, vibe_label: label }).meter),
  [0, 1, 2, null],
  "three segments, and no meter for anything else",
);
assert.deepStrictEqual([...T.METER_LABELS], ["Not much", "Mixed", "Interested"]);
assert.deepStrictEqual(
  T.decodeView({ vibe_label: "Mixed signals", vibe_headline: "Hard to say." }, "Aanya"),
  { headline: "Hard to say.", meter: 1, caption: T.toolCaption("Aanya"), good: [], watch: [], also: [], next: [], replies: [] },
  "missing lists do not break it",
);
console.log("tools: decode result: 8/8 pass");

// The four feature tools
const feature = {
  generation_id: "g1",
  feature_id: "settle_the_fight",
  verdict: "It was about feeling ignored.",
  points: [
    { text: "You wanted a heads up", tone: "warning" },
    { text: "Both of you came back", tone: "positive" },
    { text: "It started over a late reply", tone: "neutral" },
    { text: "Something untagged", tone: "odd" },
    { text: "  ", tone: "positive" },
  ],
  actions: ["Name the feeling first.", "Offer one small fix."],
  replies: ["I got sharp earlier, sorry. Can we start over?"],
};
assert.deepStrictEqual(T.featureView(feature), {
  headline: "It was about feeling ignored.",
  meter: null,
  caption: null,
  good: ["Both of you came back"],
  watch: ["You wanted a heads up"],
  also: ["It started over a late reply", "Something untagged"],
  next: ["Name the feeling first.", "Offer one small fix."],
  replies: ["I got sharp earlier, sorry. Can we start over?"],
});
assert.deepStrictEqual(
  T.featureView({ verdict: "Fine." }),
  { headline: "Fine.", meter: null, caption: null, good: [], watch: [], also: [], next: [], replies: [] },
);
const noReplies = { replies: [] };
const oneReply = { replies: ["x"] };
assert.deepStrictEqual(T.resultActions("decode", noReplies, true), { writeReply: true, askLovli: false, save: true });
assert.deepStrictEqual(T.resultActions("decode", noReplies, false), { writeReply: true, askLovli: false, save: false }, "save needs a person");
assert.deepStrictEqual(T.resultActions("what_should_i_do", noReplies, true), { writeReply: true, askLovli: false, save: true });
assert.deepStrictEqual(T.resultActions("what_should_i_do", oneReply, true), { writeReply: false, askLovli: false, save: true }, "a reply is already there");
assert.deepStrictEqual(T.resultActions("settle_the_fight", oneReply, false), { writeReply: false, askLovli: false, save: false });
assert.deepStrictEqual(T.resultActions("glow_up_reply", oneReply, true), { writeReply: false, askLovli: false, save: false }, "the replies are the answer");
assert.deepStrictEqual(T.resultActions("red_flag_check", noReplies, true), { writeReply: false, askLovli: true, save: true }, "never a reply button on a red flag check");
console.log("tools: feature result and its buttons: 9/9 pass");

// Red flag check: the safety behaviour is unchanged
assert.deepStrictEqual(T.RED_FLAG_VERDICTS.map(T.isSafetyTier), [false, false, false, true], "four tiers, one of them the safety tier");
assert.strictEqual(T.isSafetyTier("  this is serious, please don't brush it off."), true);
assert.strictEqual(T.isSafetyTier(""), false);
const flag = (verdict) => ({ verdict, points: [{ text: "They checked your phone.", tone: "warning" }, { text: "They said sorry.", tone: "positive" }, { text: "Third.", tone: "neutral" }] });
assert.strictEqual(
  T.askAboutRedFlag(flag("Mild, but fixable.")),
  'I just used "Red flag check". Your take was: "Mild, but fixable." They checked your phone. They said sorry. Is this actually a big deal, or am I overthinking it?',
);
assert.ok(
  T.askAboutRedFlag({ verdict: "Mild, but fixable.", points: [{ text: "No full stop here", tone: "warning" }, { text: "Nor here", tone: "neutral" }] })
    .includes("No full stop here. Nor here. Is this"),
  "points read as sentences",
);
// The safety tier: nothing is headed "Good signs".
const serious = flag("This is serious, please don't brush it off.");
assert.deepStrictEqual(T.featureViewFor("red_flag_check", serious).good, [], "no Good signs heading in the safety tier");
assert.deepStrictEqual(T.featureViewFor("red_flag_check", serious).watch, ["They checked your phone."]);
assert.deepStrictEqual(T.featureViewFor("red_flag_check", serious).also, ["They said sorry.", "Third."], "the point still shows, under a plain heading");
assert.deepStrictEqual(T.featureViewFor("red_flag_check", flag("Mild, but fixable.")).good, ["They said sorry."], "the other tiers are unchanged");
assert.deepStrictEqual(T.featureViewFor("settle_the_fight", serious).good, ["They said sorry."], "and so are the other tools");
const severe = T.askAboutRedFlag(flag("This is serious, please don't brush it off."));
assert.ok(severe.endsWith("Help me think through what to do next. I want to handle this safely."), "the safety tier asks how to handle it safely");
assert.ok(!/overthinking|big deal/i.test(severe), "and never invites the user to play it down");
assert.strictEqual(T.askAboutRedFlag({ verdict: "All clear, no red flags." }), 'I just used "Red flag check". Your take was: "All clear, no red flags." Is this actually a big deal, or am I overthinking it?');
console.log("tools: red flag tiers, the safety tier layout and the Ask Lovli handoff: 13/13 pass");

// Saving to a person's notes
assert.deepStrictEqual(
  T.savedToolMoment("decode", " Mixed, leaning open. ", "7 Dec", "2026-12-07"),
  { title: "Decode the chat", date_label: "7 Dec", date: "2026-12-07", detail: "Mixed, leaning open.", upcoming: false },
);
assert.strictEqual(T.savedToolMoment("what_should_i_do", "", "7 Dec", "2026-12-07").title, "Plan a date");
assert.strictEqual(T.savedToolMoment("what_should_i_do", "", "7 Dec", "2026-12-07").detail, null);
console.log("tools: saved moment: 3/3 pass");
}

// ---- Lovli Premium (5.10, decision 19) --------------------------------------------------
{
const M = loadTs("src/utils/premium-logic.ts");
assert.deepStrictEqual(M.PREMIUM_PRICES, { yearly: 3499, monthly: 399 });
assert.strictEqual(M.rupees(3499), "₹3,499");
assert.strictEqual(M.rupees(399), "₹399");
assert.strictEqual(M.rupees(291.58), "₹292");
assert.strictEqual(M.rupees(12000), "₹12,000");
assert.strictEqual(M.rupees(1005), "₹1,005");
// The two claims on the yearly card follow from the two prices.
assert.strictEqual(M.yearlySavingPercent(), 27, "3,499 against twelve months at 399");
assert.strictEqual(M.savingBadge(), "Save 27%");
assert.strictEqual(M.yearlyPerMonthLine(), "About ₹292 a month");
assert.strictEqual(M.planPrice("yearly"), "₹3,499");
assert.strictEqual(M.planPeriod("yearly"), "per year");
assert.strictEqual(M.planPrice("monthly"), "₹399");
assert.strictEqual(M.planPeriod("monthly"), "per month");
assert.deepStrictEqual([...M.PREMIUM_BENEFITS], [
  "Unlimited replies, every day",
  "All six tools, as often as you like",
  "Ask Lovli as often as you like",
]);
assert.ok(!M.PREMIUM_BENEFITS.some((b) => /notes for everyone|better ai|priority/i.test(b)), "no limit on people is sold, and no better AI claim");
assert.strictEqual(M.TRIAL_BUTTON, "Start 7-day free trial");
assert.strictEqual(
  M.trialTerms("yearly"),
  "Free for 7 days, then ₹3,499 a year. Renews every year until you cancel. Cancel anytime in Settings, under Subscription.",
);
assert.strictEqual(
  M.trialTerms("monthly"),
  "Free for 7 days, then ₹399 a month. Renews every month until you cancel. Cancel anytime in Settings, under Subscription.",
);
assert.strictEqual(M.WAITLIST_BUTTON, "Join the Premium waitlist");
assert.strictEqual(M.WAITLIST_LINE, "Premium isn't open yet. Join the list and I'll tell you when it opens.");
assert.ok(!/trial|renew|free for/i.test(M.WAITLIST_BUTTON + M.WAITLIST_LINE), "no trial or renewal wording while payments are off");
assert.strictEqual(M.planSpoken("yearly"), "Yearly. ₹3,499 per year. Save 27%. About ₹292 a month.");
assert.strictEqual(M.planSpoken("monthly"), "Monthly. ₹399 per month.");
assert.strictEqual(M.planStatusLine("free"), "You're on the free plan");
assert.strictEqual(M.planStatusLine(undefined), "You're on the free plan");
assert.strictEqual(M.planStatusLine("pro"), "You're on Premium");
assert.strictEqual(M.planBadge("pro"), "Premium");
assert.strictEqual(M.planBadge("free"), "Free");
console.log("premium: prices, the yearly claims, benefits, terms and waitlist copy: 28/28 pass");
}

// ---- Narrow phones and large text: what stacks (Phase 8) ----
{
const L = loadTs("src/utils/reply-logic.ts");
// The composer's two buttons: side by side from 390 wide, stacked below it.
assert.strictEqual(L.composerActionsStacked(320), true);
assert.strictEqual(L.composerActionsStacked(360), true, "both labels are cut at 360 side by side");
assert.strictEqual(L.composerActionsStacked(375), true);
assert.strictEqual(L.composerActionsStacked(389), true);
assert.strictEqual(L.composerActionsStacked(390), false);
assert.strictEqual(L.composerActionsStacked(402), false);
assert.strictEqual(L.composerActionsStacked(430), false);
assert.strictEqual(L.composerActionsStacked(402, 1.3), true, "larger text stacks them on a wide phone");
assert.strictEqual(L.composerActionsStacked(430, 1), false);
assert.strictEqual(L.composerActionsStacked(430, 0), false, "a missing text scale counts as standard");
// Lovli's pick: one row of buttons from 375 wide, two rows below it.
assert.strictEqual(L.pickActionsStacked(320), true);
assert.strictEqual(L.pickActionsStacked(360), true);
assert.strictEqual(L.pickActionsStacked(375), false);
assert.strictEqual(L.pickActionsStacked(390), false);
assert.strictEqual(L.pickActionsStacked(430), false);
assert.strictEqual(L.pickActionsStacked(430, 1.35), true, "larger text takes two rows");
// The pick up card: its buttons stack when "Continue with <name>" would not fit.
assert.strictEqual(L.continueWithLabel("Aanya"), "Continue with Aanya");
assert.strictEqual(L.pickupButtonsStacked(390, "Aanya"), false);
assert.strictEqual(L.pickupButtonsStacked(430, "Aanya"), false);
assert.strictEqual(L.pickupButtonsStacked(320, "Aanya"), true);
assert.strictEqual(L.pickupButtonsStacked(360, "Aanya"), true);
assert.strictEqual(L.pickupButtonsStacked(430, "Meenakshi Subramanian-Iyer"), true, "a long name stacks them at any width");
assert.strictEqual(L.pickupButtonsStacked(430, "Aanya", 1.5), true, "larger text stacks them");
console.log("narrow phones and large text: composer buttons, pick buttons, pick up card: 23/23 pass");
}

// ---- Consent to send data to Anthropic (App Store 5.1.2(i)) ----
{
const C = loadTs("src/utils/consent-logic.ts");
// Nothing goes to the model without an explicit yes.
assert.strictEqual(C.canSendToModel(true), true);
assert.strictEqual(C.canSendToModel(false), false, "Not now sends nothing");
assert.strictEqual(C.canSendToModel(null), false, "no answer sends nothing");
// The screen shows on the way in only when the question was never answered.
assert.strictEqual(C.asksOnEntry(null), true);
assert.strictEqual(C.asksOnEntry(false), false, "Not now is an answer: no screen at every launch");
assert.strictEqual(C.asksOnEntry(true), false);
// Where a signed in user goes: consent first, then Quick setup or the app.
assert.strictEqual(C.routeAfterSignIn(null, true), "/consent", "a new account sees it before Quick setup");
assert.strictEqual(C.routeAfterSignIn(null, false), "/consent", "an existing account with no answer sees it");
assert.strictEqual(C.routeAfterSignIn(true, true), "/onboarding");
assert.strictEqual(C.routeAfterSignIn(false, true), "/onboarding");
assert.strictEqual(C.routeAfterSignIn(true, false), "/(tabs)/reply");
assert.strictEqual(C.routeAfterSignIn(false, false), "/(tabs)/reply");
// What the account says. A server older than the field says nothing at all.
assert.strictEqual(C.cloudAiConsent({ ai_consent: true }), true);
assert.strictEqual(C.cloudAiConsent({ ai_consent: false }), false);
assert.strictEqual(C.cloudAiConsent({ ai_consent: null }), null);
assert.strictEqual(C.cloudAiConsent({ default_vibe: "Playful" }), undefined, "an older server does not know the field");
assert.strictEqual(C.cloudAiConsent(null), undefined);
assert.strictEqual(C.cloudAiConsent({ ai_consent: "yes" }), null, "only true and false are answers");
// Phone and account together.
assert.deepStrictEqual(C.mergeAiConsent(null, null), { value: null, push: false }, "no answer anywhere");
assert.deepStrictEqual(C.mergeAiConsent(null, undefined), { value: null, push: false });
assert.deepStrictEqual(C.mergeAiConsent(null, true), { value: true, push: false }, "agreed on another phone: not asked again");
assert.deepStrictEqual(C.mergeAiConsent(null, false), { value: false, push: false });
assert.deepStrictEqual(C.mergeAiConsent({ value: true, synced: true }, false), { value: false, push: false }, "turned off on another phone");
assert.deepStrictEqual(C.mergeAiConsent({ value: false, synced: true }, true), { value: true, push: false });
assert.deepStrictEqual(C.mergeAiConsent({ value: false, synced: false }, true), { value: false, push: true }, "turned off here while offline wins and is sent");
assert.deepStrictEqual(C.mergeAiConsent({ value: true, synced: false }, null), { value: true, push: true }, "an answer the account never got is sent again");
assert.deepStrictEqual(C.mergeAiConsent({ value: true, synced: false }, undefined), { value: true, push: true }, "kept through a server that cannot store it");
assert.deepStrictEqual(C.mergeAiConsent({ value: true, synced: true }, null), { value: true, push: true }, "the account lost it: send it again");
assert.deepStrictEqual(C.mergeAiConsent({ value: true, synced: true }, true), { value: true, push: false });
// What the server made of an answer.
assert.strictEqual(C.storeOutcome(true, { ok: true, prefs: { ai_consent: true } }), "stored");
assert.strictEqual(C.storeOutcome(false, { ok: true, prefs: { ai_consent: false } }), "stored");
assert.strictEqual(C.storeOutcome(true, { ok: true, prefs: { default_vibe: "Playful" } }), "unsupported");
assert.strictEqual(C.storeOutcome(true, { ok: true, prefs: { ai_consent: null } }), "unsupported");
assert.strictEqual(C.storeOutcome(true, { ok: false, status: 400 }), "unsupported", "an older server drops the field and answers 400");
assert.strictEqual(C.storeOutcome(true, { ok: false }), "failed", "no connection");
assert.strictEqual(C.storeOutcome(true, { ok: false, status: 500 }), "failed");
assert.strictEqual(C.storeOutcome(true, { ok: false, status: 503 }), "failed");
// The server's own refusal.
assert.strictEqual(C.isConsentRefusal(403, "ai_consent_required"), true);
assert.strictEqual(C.isConsentRefusal(403, "Forbidden"), false);
assert.strictEqual(C.isConsentRefusal(401, "ai_consent_required"), false);
assert.strictEqual(C.isConsentRefusal(undefined, undefined), false);
console.log("consent: who may send, where sign in goes, phone and account, the server's answers: 41/41 pass");
}
