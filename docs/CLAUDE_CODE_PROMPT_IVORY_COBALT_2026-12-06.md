# Claude Code prompt: Lovli "Ivory & Cobalt" redesign, whole app

Written 2026-12-06 from the Claude Design canvas "Lovli Ivory & Cobalt" (28 artboards). The design source files are in `docs/design/ivory-cobalt/` as `.dc.html` (one file per artboard, every style inline). This document is the full written spec, so you do not need to read all of them. Open a specific file when a measurement here is unclear.

How to run it: from the repo root, tell Claude Code:

> Read docs/CLAUDE_CODE_PROMPT_IVORY_COBALT_2026-12-06.md from top to bottom and follow it. Start with Phase 0 and stop when it says stop.

Aman: section 9 (open decisions) is the part that needs you. Every item has a default so the work never blocks. Change a default by editing that table before you start, or by telling Claude Code at a phase stop.

---

## 0. What this is and how to work

You are replacing the whole visual language and a large part of the UX of the Lovli mobile app (`mobile/`, Expo SDK 54, React Native 0.81, TypeScript, expo-router). The current app is "V3 dark glass": dark background, lavender accent, blur and gradients, Bricolage Grotesque and Outfit. The new app is "Ivory & Cobalt": light ivory background, white cards with hairline borders, one cobalt accent, Fraunces for brand moments and Plus Jakarta Sans for everything else. The idea behind it is "human first, technology second": calm, plain, honest, no glow, no gradients, no AI ornaments.

It also changes the product flow. The Reply tab loses its intent step and goes straight from the home composer to the replies. Memory becomes People. More goes from nine tools to six. Settings is reorganised and gains a "What Lovli keeps" screen.

Rules that apply to every phase:

1. Read `CLAUDE.md` first and follow it. The three rules that bite here: user facing copy never contains em dashes, en dashes or spaced hyphens (`yarn lint:copy`); font family names live only in `mobile/src/theme/typography.ts`; no sparkle or star glyph anywhere.
2. Every copy string in this document is exact. Use it character for character, including punctuation. Where the text says "proposed" the string is not from the design and Aman still has to approve it, so list those in your phase report.
3. Never invent a claim about privacy, retention, pricing or what Lovli can do. If a screen needs a fact you cannot verify in the code, stop and ask. The design removed "Read once, never saved" for exactly this reason.
4. Work in the phases in section 10. One branch, `ivory-cobalt`, one commit per phase, and stop after each phase with the report described there. Do not merge to main and do not open a PR until Aman says so.
5. After every phase these must pass from `mobile/`: `yarn typecheck`, `yarn lint`, `yarn lint:copy`, `node scripts/test-pure-logic.js`.
6. Do not touch `frontend/`. Do not touch `backend/` unless a phase explicitly says so. Never run `expo prebuild`. Never commit `mobile/ios` or `mobile/android`.
7. Keep what is not visual: the API client and endpoint contracts in `src/api`, `AuthContext` and session handling, SecureStore for the JWT, analytics event names and properties (`src/lib/analytics.ts`), memory events (`src/lib/memory-events.ts`), notifications logic, `AppLockGate`, app switcher protection, haptics, image compression. Keep existing `testID` values on any element that still exists after the redesign.
8. Priority when sources disagree: Aman's decisions in section 9, then this document for behaviour and copy, then the `.dc.html` file for a measurement, then the existing code.
9. The artboards are 390 wide with a 50px spacer at the top and 22px at the bottom. Those stand for the status bar and home indicator. Use real safe area insets instead.

## 1. Design tokens

Replace `mobile/src/theme/colors.ts` and `typography.ts`. During the migration keep a clearly marked temporary `legacy` block that maps every old token name still imported somewhere to the nearest new value, so screens that have not been redesigned yet keep compiling. The last phase deletes that block and proves with `yarn typecheck` that nothing uses it. Delete `gradients` at the end as well. Nothing in the new design uses a gradient, a blur or a glow.

### 1.1 Colour

| Token | Value | Use |
|---|---|---|
| `bg` | `#F7F5EF` | App background (ivory) |
| `surface` | `#FFFFFF` | Cards, inputs, sheets, navigation |
| `brand` | `#1746D1` | Primary actions, selected, links, brand mark (cobalt) |
| `brandPressed` | `#1235A6` | Pressed primary |
| `brandTint` | `#E5EBFF` | Selected option, active tab, Lovli's pick |
| `text` | `#111827` | Headings and body |
| `textSecondary` | `#555B66` | Supporting text, placeholders, inactive tabs |
| `border` | `#DDDCD6` | Decorative borders and dividers only |
| `inputEdge` | `#85837C` | Boundary of inputs and unselected controls (3:1) |
| `disabledFill` | `#ECEAE4` | Disabled button fill |
| `disabledText` | `#8B8E96` | Disabled label |
| `positive` | `#176B5B` | Good signs, success |
| `positiveBg` | `#DDECE4` | |
| `negative` | `#B8394B` | Errors, destructive |
| `negativeBg` | `#F8DEE1` | |
| `negativeOnBg` | `#A32D3F` | Error text and icon on `negativeBg` |
| `caution` | `#8A5000` | Warnings, limits |
| `cautionBg` | `#FFF0D5` | |

Values that appear in the artboards and are not in the token table. Add them as tokens too:

| Token | Value | Use |
|---|---|---|
| `scrim` | `rgba(17,24,39,0.38)` | Behind sheets and dialogs |
| `toastBg` | `#111827` | Toast background, white text |
| `skeleton` | `#DDDCD6` | Skeleton bars on white |
| `skeletonOnTint` | `#C9D5FB` | Skeleton bars on `brandTint` |
| `skeletonOnTintStrong` | `#B9C7F5` | First skeleton bar on `brandTint`, and the outgoing bars in the screenshot placeholder |
| `thumbBusyOverlay` | `rgba(247,245,239,0.82)` | Over a thumbnail while uploading or reading |
| `thumbFailedOverlay` | `rgba(248,222,225,0.9)` | Over a thumbnail after a failed upload |
| `shadowFloat` | `0 8 24 rgba(17,24,39,0.18)` | Toast |
| `shadowDialog` | `0 12 32 rgba(17,24,39,0.12)` | Confirmation dialog |
| `shadowNav` | `0 8 24 rgba(17,24,39,0.10)` | Bottom navigation (added 2026-12-07, see 9.1) |

Colour balance is roughly ivory 60, white 20, cobalt 10, text 10. Cobalt is for actions, selection, links and the brand mark. Most cards and icons stay neutral. The decorative border is 1.3:1 against ivory, so it is never the only boundary of an input: inputs and unselected radios use `inputEdge`. Every state carries text or an icon, never colour alone. `negative` is never used for text on `negativeBg` (4.44:1); use `negativeOnBg` there.

### 1.2 Typography

Two families plus one fallback.

- Fraunces Semibold (600): brand moments only. That means the wordmark, the Welcome headline, the onboarding headline, the Premium headline, the "You decide what stays." headline on the privacy screen, and the L. monogram. Never on functional screens.
- Plus Jakarta Sans 400, 500, 600, 700: everything else.
- Noto Sans Devanagari 400, 600: Devanagari text.

Install with `npx expo install @expo-google-fonts/fraunces @expo-google-fonts/plus-jakarta-sans @expo-google-fonts/noto-sans-devanagari`, load them in `app/_layout.tsx` in place of Bricolage Grotesque and Outfit, then remove the two old font packages. Check the real export names in each package before you write the imports.

Two fidelity details:

- Fraunces has an optical size axis and the design renders it with automatic optical sizing, so headlines at 26 to 56px use the high contrast display cut. The static file in the expo-google-fonts package is the text cut and will look heavier. Prefer bundling a display optical size instance of Fraunces Semibold in `mobile/assets/fonts/` and loading that under the display token: for example a 72pt static instance from the official Fraunces release (OFL licensed), or an instance cut from the variable font at optical size 72. If you cannot get it, use the package file and say so in the Phase 1 report.
- Plus Jakarta Sans has no Devanagari. Add a small helper in `typography.ts` that returns the Noto Sans Devanagari family at the matching weight when a string contains characters in U+0900 to U+097F, and use it for chat bubbles, reply text, the composer and the language label. Check that the rupee sign renders in Plus Jakarta Sans at 400, 600 and 700. If it does not, keep a `currency` font token the way the current file does.

Type scale. Sizes are px in the design and map one to one to React Native points. Letter spacing in the design is in em: multiply by the font size.

| Style | Font | Size / line | Spacing | Where |
|---|---|---|---|---|
| Display | Fraunces 600 | 40 / 44 and 42 / 46 | -0.015em | Welcome headline 42/46, Premium headline 40/44 |
| Display small | Fraunces 600 | 34 / 38 | -0.01em | Onboarding headline |
| Display xs | Fraunces 600 | 28 / 32 | 0 | Privacy screen headline |
| Wordmark | Fraunces 600 | 26 in tab header, 38 on Welcome, line height 1 | -0.01em | "Lovli." |
| Heading 1 | Jakarta 700 | 30 / 36 | -0.01em | Tab screen titles and the greeting |
| Heading 2 | Jakarta 700 | 22 / 28, 24 / 30, 28 / 34 | 0 | Sheet titles 22, result and limit headings 24, person name 28 |
| Title bar | Jakarta 700 | 18 / 24 | 0 | Pushed screens |
| Card title | Jakarta 700 | 16 to 18, line 1.3 | 0 | Cards and rows |
| Reply, pick | Jakarta 600 | 19, line 1.45 | 0 | Lovli's pick text |
| Body | Jakarta 400 | 15 to 16, line 1.5 to 1.6 | 0 | Advice, replies, paragraphs |
| Row title | Jakarta 500 | 15.5, line 1.35 | 0 | List rows |
| Secondary | Jakarta 400 | 13 to 14, line 1.4 to 1.45 | 0 | Helper text |
| Section label | Jakarta 700 | 14 / 20, `textSecondary` | 0 | Above groups. Sentence case, not uppercase |
| Button | Jakarta 600 | 15 to 16 | 0 | All buttons |
| Chip | Jakarta 500 (600 when selected) | 14 | 0 | Chips |
| Small bold label | Jakarta 700 | 12.5 to 13.5 | 0 | "Lovli's pick", tone labels, badges |
| Tab label | Jakarta 600 (700 active) | 11.5 / 14 | 0 | Bottom navigation only |

The current app uses uppercase eyebrow labels ("HOW ARE YOU FEELING?"). Those are gone. Section labels are sentence case.

Text must scale with the system font size. Headings wrap. Nothing truncates except single line metadata.

### 1.3 Spacing, radius, elevation

- Spacing steps: 4, 8, 12, 16, 20, 24, 32, 40.
- Screen side padding 20. Brand screens (Welcome, Auth, Onboarding, Premium) use 24. At 320 wide use 16.
- Radius: 12 small (thumbnail, icon tile, segment), 14 inner button and banner, 16 input and option row and toast, 18 card, 20 composer and large card and Lovli's pick, 24 dialog, 26 button and sheet top corners, 999 chip and pill.
- Elevation: borders first. Shadow only on things that float: the toast, the dialog and the bottom navigation (`shadowNav`). Sheets use the scrim and no shadow. Cards never have a shadow.
- Tap targets are 44 or more, including the remove control on a thumbnail (the visible circle is 22, the hit area is 44).

### 1.4 Motion

| What | Duration | Notes |
|---|---|---|
| Button press, chip select | 100 to 150ms | Colour change only. No scale, no opacity dip |
| Copy toast, insight expand, thumbnail appear | 150 to 250ms | Fade and 8px slide |
| Sheets, screen push | 250 to 350ms | Ease out |
| Loading dots, skeleton pulse | 1.2 to 1.4s loop | Stops under reduced motion |

Loading dots: three 6px circles, 4px apart. Each animates opacity 0.25 to 1 and translateY 0 to -2 over 1.2s ease in out, staggered by 0, 0.15 and 0.3s. Skeleton pulse: opacity 0.55 to 1 over 1.4s ease in out. Use the existing `useReduceMotion` hook: under reduced motion both stop and render static. The root Stack currently uses `animation: "fade"`. Pushed screens should use the platform default push, and Premium should present as a modal.

### 1.5 Icons

One outlined family: 24 grid, stroke 1.8, round caps and joins, no fill. No filled icons, no emoji icons, no gradient icons. Emoji appear only inside message text (chat bubbles and replies).

Build `src/components/Icon.tsx` on `react-native-svg` (already installed) with props `name`, `size` (default 24), `color` (default `colors.text`). Use exactly the shapes below, all in a `0 0 24 24` viewBox with `fill="none"`, `strokeWidth={1.8}`, `strokeLinecap="round"`, `strokeLinejoin="round"`. Then replace every `Ionicons` usage in `app/` and `src/`. When no file imports `@expo/vector-icons` any more, leave the package installed (Expo uses it) but there should be no imports.

```
alert-triangle   path "M12 4l9 15.5H3z" + path "M12 10v4.5M12 17.3v.2"
arrow-right      path "M5 12h14M13 6l6 6-6 6"
arrow-up         path "M12 19V5M6 11l6-6 6 6"
bell             path "M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15z" + path "M10 20.5a2.2 2.2 0 0 0 4 0"
bookmark         path "M7 4h10a1 1 0 0 1 1 1v15l-6-4-6 4V5a1 1 0 0 1 1-1z"
calendar         rect x4 y5 w16 h15 rx3 + path "M4 10h16M8.5 3v4M15.5 3v4"
check            path "M5 12.5l4.5 4.5L19 7.5"
chevron-down     path "M6 9l6 6 6-6"
chevron-left     path "M15 6l-6 6 6 6"
chevron-right    path "M9 6l6 6-6 6"
chevron-up       path "M6 15l6-6 6 6"
clipboard        rect x5 y4.5 w14 h16.5 rx2.5 + rect x9 y2.5 w6 h4 rx1.2 + path "M9 11.5h6M9 15.5h4"
clock            circle cx12 cy12 r8.5 + path "M12 7.5v5l3 2"
copy             rect x8.5 y8.5 w11.5 h11.5 rx2.5 + path "M15.5 8.5V6.5A2.5 2.5 0 0 0 13 4H6.5A2.5 2.5 0 0 0 4 6.5V13a2.5 2.5 0 0 0 2.5 2.5h2"
dots-horizontal  circle cx5.5 cy12 r1.2 + circle cx12 cy12 r1.2 + circle cx18.5 cy12 r1.2
flag             path "M5 21V4M5 4.5h12l-2.5 4 2.5 4H5"
globe            circle cx12 cy12 r8.5 + path "M3.5 12h17M12 3.5c2.5 2.5 3.5 5.3 3.5 8.5s-1 6-3.5 8.5c-2.5-2.5-3.5-5.3-3.5-8.5s1-6 3.5-8.5z"
grid             rect x4 y4 w7 h7 rx2 + rect x13 y4 w7 h7 rx2 + rect x4 y13 w7 h7 rx2 + rect x13 y13 w7 h7 rx2
handshake        path "M3.5 8.5l4-2 4.5 1.5 4-1.5 4.5 2v7l-3 .5-5 3.5-5-3.5-4-.5z" + path "M12 8l-3 3.5 2.5 1.5L14 11"
heart            path "M12 20s-7-4.4-7-9.6C5 7.5 7 6 9 6c1.6 0 2.6.9 3 2 .4-1.1 1.4-2 3-2 2 0 4 1.5 4 4.4 0 5.2-7 9.6-7 9.6z"
history          path "M4 12a8 8 0 1 0 2.5-5.8L4 8.5" + path "M4 4.5v4h4M12 8v4.5l3 1.8"
image-up         rect x3 y4 w18 h16 rx3 + circle cx8.5 cy9.5 r1.5 + path "M4 17l4.5-4 3.5 3" + path "M16 17v-6M13.5 13.5L16 11l2.5 2.5"
info             circle cx12 cy12 r8.5 + path "M12 11v5.5M12 7.6v.2"
lock             rect x5 y10.5 w14 h10 rx2.5 + path "M8 10.5V8a4 4 0 0 1 8 0v2.5"
log-out          path "M10 4.5H6.5a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2H10M15 8l4 4-4 4M19 12H9.5"
message-dots     path "M5 5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-6l-5 4v-4H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z" + path "M8 11h.01M12 11h.01M16 11h.01"
message-square   path "M5 5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-6l-5 4v-4H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z"
pen-line         path "M4 20h16" + path "M6 16l1-3.5L16 3.5a1.8 1.8 0 0 1 2.5 2.5L9.5 15z"
pencil           path "M4 20l1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L8 19z" + path "M14.5 6.5l3 3"
plus             path "M12 5v14M5 12h14"
refresh          path "M20 11a8 8 0 0 0-14.5-4.5L4 8" + path "M4 4v4h4" + path "M4 13a8 8 0 0 0 14.5 4.5L20 16" + path "M20 20v-4h-4"
search           circle cx11 cy11 r6.5 + path "M16 16l4.5 4.5"
trash            path "M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13M10 11v5.5M14 11v5.5"
user             circle cx12 cy8 r4 + path "M4.5 20c.8-3.8 3.8-6 7.5-6s6.7 2.2 7.5 6"
users            circle cx9 cy8.5 r3.5 + path "M2.5 19.5c.6-3.2 3.2-5 6.5-5s5.9 1.8 6.5 5" + path "M16 5.3a3.5 3.5 0 0 1 0 6.4M18.5 14.9c1.7.7 2.7 2.2 3 4.6"
x                path "M6 6l12 12M18 6L6 18"
```

## 2. The brand

- Wordmark: "Lovli" in Fraunces Semibold, `text` colour, followed by a full stop in `brand`. On a cobalt background the whole mark is one colour, ivory `#F7F5EF`. Smallest size is 22.
- The motif is the cobalt full stop. It is not a sparkle, a robot or an orb. Use it once per screen at most. It never animates on its own.
- In the artboards the full stop is cobalt only in the wordmark. In the greeting ("Hey Aman.") the name is cobalt and the full stop is `text` colour. In the Welcome headline the whole second line is cobalt. Build what the artboards show.
- Lovli's avatar: a `brand` circle with "L." in Fraunces Semibold, ivory. Font size is 0.56 of the diameter (32 gives 18, 36 gives 20, 48 gives 27). Accessibility label "Lovli". Used in Ask Lovli and on the Generating screen.
- App icon: a cobalt square with rounded corners (radius 22.5 percent of the side) and "L." in Fraunces Semibold, ivory, font size 62 percent of the side, letter spacing -0.02em, centred. See section 9, decision 15, before you change any icon asset.
- Voice. Say: "Show me the chat." "Let's find the right words." "Need a little inspiration?" "The little things that matter." Never say: "AI-powered reply generation", "She's testing you.", "Advanced relationship analysis", "Read once, never saved." First person, plain, hedged when guessing about another person.

Replace `LovliLogo.tsx` with a `Wordmark` component (prop `size`, prop `onCobalt`) and add `LovliAvatar` (prop `size`). Delete `AmbientGlow.tsx` and `GlassCard.tsx` once nothing imports them.

## 3. Components

Build or rebuild these in `src/components/`. Reuse the existing file where one exists (`PrimaryButton`, `SecondaryButton`, `Chip`, `Input`, `Screen`, `AppHeader`, `PersonChip`, `ToastContext`) and keep its props where you can, so call sites change less. All text in Plus Jakarta Sans unless stated.

**Button.** Radius 26, horizontal padding 22, gap 8 between icon and label, icon 18, weight 600. Heights: 52 for full width calls to action and the composer row (font 16); 48 for full width secondary actions in lists (font 16); 46 for action rows on cards, profile actions, dialog and empty state buttons (font 15 to 15.5); 44 for compact buttons such as "Add person", "Keep" and "Continue with Aanya" (font 14.5).
- Primary: `brand` fill, white label. Pressed: `brandPressed`. Disabled: `disabledFill` with `disabledText`, and it is really disabled for assistive tech. Loading: three white loading dots, then the label "Writing".
- Secondary: `surface` fill, `text` label, 1px `border`. Pressed: fill becomes `bg`. Disabled: label `disabledText`.
- Tinted: `brandTint` fill and border, `brand` label. Used for "Continue with Aanya".
- Text button: no fill, `brand` label, padding 0 8. "Not now".
- Destructive: the secondary button with a `negative` label and icon. The confirm button inside a dialog is filled `negative` with a white label.
- Icon button: 46 circle, `surface` fill, 1px `border`, icon 20 (regenerate). Plain icon button: 44 circle, transparent, icon 19 to 20 in `text` (title bar) or `textSecondary` (copy, edit, delete on rows).
- Inline link button: min height 44, padding 0 6, 14 / 700 in `brand`. "Cancel", "Replace", "Try again", "Remove", "Open settings".

**Chip.** Height 44, pill, padding 0 14, gap 6, 14 / 500, `surface` fill, 1px `border`, `text` label. Selected: `brandTint` fill, 1px `brand` border, `brand` label at 600, with a leading check icon 16.

**Segmented control** (onboarding language). Container: `surface`, 1px `border`, radius 16, padding 4, gap 4. Segment: height 44, radius 12, 15 / 500, transparent. Selected: 1.5px `brand` border, `brandTint` fill, `brand` label at 700.

**Switch.** 48 by 28 pill, padding 3, white 22 knob. On: `brand` track, knob right. Off: `inputEdge` track, knob left. `accessibilityRole="switch"` with checked state.

**Badge.** Pill, 12.5 / 700. Positive ("Save 27%"): `positiveBg` and `positive`, height 24 (22 inside the plan card), padding 0 10 (0 8). Brand ("Example chat"): `brandTint` and `brand`, height 24. Neutral ("Free"): `bg` fill, 1px `border`, `textSecondary`, height 26.

**Text field.** Label 14 / 600, 6 below it. Field height 52, radius 16, `surface`, 1px `inputEdge`, padding 0 16, text 16 / 24, placeholder `textSecondary`. Focused: 2px `brand` border. Error: 1.5px `negative` border and, 6 below, a row with the alert-triangle icon 15 and the message in 13 / 600 `negative`. Multiline: min height 96, padding 14 16. An "Optional" suffix in a label is weight 500 in `textSecondary`.

**Card.** `surface`, 1px `border`, radius 18, padding 16. People cards and empty states use radius 20.

**Grouped list.** A card with padding 0 16. Rows: min height 56, padding 10 0, gap 12, 1px `border` divider under every row except the last. Row title 15.5 / 500. Optional second line 13 `textSecondary`, 2 below. Optional value on the right in 14.5 `textSecondary`. Optional chevron-right 18 in `textSecondary`. Optional leading icon 20 in `textSecondary`. A destructive row has a `negative` title.

**Section label.** 14 / 20, 700, `textSecondary`, 8 below it. Sections are 20 apart.

**Tab screen header** (Reply home only). Height 52, padding 0 20, wordmark at 26 on the left. On the right, 6 apart: the allowance chip (height 32, pill, `surface`, 1px `border`, padding 0 12, 13 / 600 `textSecondary`, opens Premium) and the profile avatar (34 circle, `brandTint`, initial in `brand` 14 / 700, inside a 44 hit area, accessibility label "Profile and settings", opens Settings).

**Title bar** (pushed screens). Height 52, padding 0 10, gap 4. Back: 44 plain icon button with chevron-left 20, accessibility label "Back". Title 18 / 24, 700, flex 1. Right slot: a text link (15 / 600 `brand`, padding 12), a 44 icon button, or meta text (13 / 600 `textSecondary`).

**Bottom navigation.** A floating pill, not a full width bar (changed 2026-12-07, full spec in 9.1). It sits 16 from the left and right edges with its bottom at the safe area inset plus 8, at least 12 from the screen edge, and at most 400 wide and centred on wide screens. Container: height 64, radius 999, padding 6, `surface`, 1px `border`, `shadowNav`. Nothing behind it: no blur, no backdrop, content shows underneath. Four tabs, each flex 1 with radius 999: icon 22, label under it in 11.5 / 14, gap 2. Active: a `brandTint` pill filling the tab, `brand` icon and label at 700. Inactive: transparent, `textSecondary` icon and label at 600. There is no small pill behind the icon. The active pill slides to the new tab in 250ms ease out, and jumps under reduced motion. Tabs: Reply (message-square), Ask Lovli (message-dots), People (users), More (grid). Same on every tab screen. Keep the swipe pager and the selection haptic. Hide the bar while the keyboard is open. No centre action button.

**Avatar.** Circle with the first letter of the name, weight 700, font size about 0.42 of the diameter. Sizes in use: 30, 32, 34, 40, 44, 48, 64. Two tint pairs: `brandTint` with `brand`, and `positiveBg` with `positive`. Pick the pair from a stable hash of the person's id so a person keeps the same colour everywhere. The signed in user's own avatar is always the cobalt pair.

**Chat bubble.** Max width 82 percent, padding 11 15, 15 / 1.45. Incoming: `surface` (or `bg` when it sits inside a white card), 1px `border`, radius 20 20 20 6, left aligned. Outgoing sample ("Lovli's pick"): `brandTint`, radius 20 20 6 20, right aligned, with the label "Lovli's pick" in 12 to 12.5 / 700 `brand` above it. The user's own message in Ask Lovli: `brand` fill, white text, radius 20 20 6 20.

**Composer.** Described in section 5.2 because it has many states.

**Person context chip.** Height 44, pill, `surface`, 1px `border`, padding 0 14 0 6, gap 8: avatar 32, then "Texting " and the name in 700, then "Change" in `brand` 600. All 14. Beside it, a caption in 12.5 `textSecondary`.

**Reply cards.** Section 5.5.

**Skeleton.** Bars 12 high, radius 6, in `skeleton` on white or `skeletonOnTint` on tint, pulsing.

**Toast.** `toastBg`, white text 14 / 500 line 1.4, radius 16, padding 12 16, gap 10, leading icon 18, `shadowFloat`. One line of text where possible. Rebuild `ToastContext` on this style and add an optional leading icon name. Keep `toast.success` and `toast.error`.

**Banner.** Inline message, radius 14, padding 12 14, gap 10: icon 18, then a title in 14 / 700, a body in 13.5 / 1.45 `text`, and optional inline link buttons. Variants: error (`negativeBg`, icon and title `negativeOnBg`, alert-triangle), caution (`cautionBg`, `caution`, info icon), success (`positiveBg`, `positive`, check), info (`brandTint`, `brand`, info icon). `accessibilityRole="alert"`.

**Bottom sheet.** `scrim` behind. Sheet: `surface`, top corners 26, padding 10 20 30 plus the bottom safe area. Grabber 36 by 4, radius 2, `border` colour, centred, 16 below it. Title 22 / 28, 700. Rebuild `PrivacySheet`'s modal mechanics into one shared `Sheet` and use it for the person picker, the limit sheet, the language picker, the settings pickers and the delete confirmations.

**Dialog.** 320 wide, `surface`, radius 24, padding 22, 1px `border`, `shadowDialog`, centred over the scrim. Title 19 / 700. Body 14.5 / 1.5 `textSecondary`, 6 below the title. Two buttons, height 46, flex 1, 8 apart, 18 above them: secondary "Cancel" and the filled confirm.

**Empty state.** A card with radius 20, padding 24 20, centred: a 48 circle in `brandTint` with a 22 icon in `brand`, a title in 18 / 700 12 below, a body in 14.5 / 1.5 `textSecondary` 4 below, and a primary button of height 46 16 below.

**Screen.** `Screen.tsx` loses its gradient background and becomes solid `bg`. The tab bar floats over content (9.1), so on a tab screen `bottomTabSpacing` adds the bar height plus its offset plus 12, and the last content clears the bar. Status bar style becomes dark content.

## 4. Navigation and structure

| Area | Screens | Navigation |
|---|---|---|
| Entry | Welcome, Sign up or log in, Quick setup | Welcome, then auth, then one optional setup screen, then Reply home |
| Reply | Reply home (first time, returning, person selected, screenshot added), person sheet, Writing, Your replies, insights open, daily limit | Tab 1. Writing and Your replies are pushed with no tab bar |
| Ask Lovli | Ask Lovli, conversation, past conversations | Tab 2. The conversation and the history are pushed with no tab bar |
| People | Your people, person profile, add or edit | Tab 3. Replaces Memory |
| More | More tools, tool input, tool result | Tab 4. Input and result are pushed |
| Account | Premium, Settings, What Lovli keeps | From the allowance chip and the avatar in the Reply home header |

Only Reply home has the wordmark header with the chip and avatar. Ask Lovli, People and More start with their Heading 1 directly under the safe area.

Routes. Keep the existing files and paths so deep links, analytics screen names and testIDs stay stable. Only the visible names change.

- `app/(tabs)/reply.tsx`: Reply home only. The intent, generating and results phases move out.
- `app/replies.tsx` (new, pushed, no tab bar): the Writing state and then Your replies.
- `app/(tabs)/ask-lovli.tsx`: Ask Lovli home. `app/ask/chat.tsx` (new) is the conversation. `app/ask/history.tsx` (new) is past conversations.
- `app/(tabs)/memory.tsx`: tab label "People", title "Your people". `app/memory/[id].tsx` is the person profile. `app/memory/add.tsx` and `app/memory/edit/[id].tsx` use the new short form.
- `app/(tabs)/more.tsx`: "More tools". `app/decode.tsx` and `app/feature/[id].tsx` share one new tool layout.
- `app/settings.tsx`, `app/settings/privacy.tsx` (new, "What Lovli keeps"), `app/settings/notifications.tsx` (new), `app/settings/learned.tsx` (existing, restyled).
- `app/paywall.tsx`: Premium, presented as a modal.
- `app/welcome.tsx`, `app/login.tsx`, `app/signup.tsx`, `app/forgot-password.tsx`, `app/onboarding.tsx`, `app/index.tsx`, `app/sample.tsx`.

The reply draft (text, screenshots, selected person, the per chat notes switch, language, situation) and the latest result must survive pushing `/replies`, coming back, a failed generation and the limit sheet. Hold it in a provider above the Stack, for example a `ReplyDraftContext`. Chat text and image URIs never go into route params or analytics properties.

Also change in this pass: `app.json` `userInterfaceStyle` to `light`, splash `backgroundColor` to `#F7F5EF`, Android adaptive icon `backgroundColor` to `#1746D1`, `StatusBar` style to dark. Icon, splash and the netinfo dependency need a new dev build, so say that in the report.

## 5. Screens

Every string in quotes is exact. "Aman" and "Aanya" stand for the user's first name and the selected person's name. "10" and "9" stand for live numbers from the usage object, never hard coded.

### 5.1 Entry

**Splash (`index.tsx`, not drawn).** Solid `bg`, the wordmark at 38 centred, the loading dots in `brand` 24 below. No tagline, no icon image, no gradient. Routing logic unchanged.

**Welcome.** Side padding 24. Top: wordmark at 38. A flexible gap (min 28). A sample exchange, 10 apart: an incoming bubble "You've been acting different lately." and, right aligned, the label "Lovli's pick" over the outgoing tinted bubble "Different in a good way or should I be worried? 😌". A flexible gap (min 28). Headline in Fraunces 42 / 46: "Less overthinking." then a line break and "More connecting." in `brand`. 14 below: "Your personal dating coach." in 18 / 600. 4 below: "Your wingman for every text, talk & situationship." in 15 `textSecondary`. 28 below: primary button "Get started", full width, opens the auth screen. 6 below, centred, min height 44: "Already have an account?" in 15 `textSecondary` and the link "Log in" in 700 `brand`, which also opens the auth screen.
Remove from the current screen: the icon image, the platform tags, "Try with a sample chat", and the line "Your chats stay yours. Read once, never stored."

**Sign up or log in (`login.tsx`).** Title bar with back and no title. Side padding 24. Heading 1: "Let's get you in." 8 below: "New or returning, it's the same step." 28 below, 12 apart, two full width secondary buttons: "Continue with Apple" and "Continue with Google". A divider row with 24 above and below: a 1px line, "or use email" in 13 / 600 `textSecondary`, a 1px line. A text field labelled "Email" with the placeholder "you@example.com". 16 below: primary button "Continue with email". At the bottom, centred, 13 `textSecondary`: "By continuing you agree to our Terms and Privacy Policy." with "Terms" and "Privacy Policy" as 600 links to the URLs the app uses today.
Use the sign in providers that exist, with their official button assets. See decision 13: Apple is hidden until it exists, Google keeps the current native flow and official asset, and "Continue with email" leads to a password step. The password step, sign up and forgot password screens are not drawn. Restyle them with the title bar, Heading 1, text fields and a primary button, keep all current logic, and use these proposed strings: password step heading "Enter your password", button "Log in", links "Forgot password?" and "New here? Create an account"; sign up heading "Create your account", fields "Name", "Email", "Password", button "Create account". Email validation error: "Enter a full email address".

**Decided after Phase 8 (2026-12-08), found on device. This replaces the two paragraphs above where they differ.** Sign up and log in are two screens, each with its own way in from Welcome.

- Welcome: "Get started" opens Create your account (`signup.tsx`). "Log in" opens Log in (`login.tsx`).
- Create your account (`signup.tsx`), top to bottom: Heading 1 "Create your account"; "Continue with Google" with the "or use email" divider under it (the same component and rules as log in, so it shows only when Google is configured); the fields "Name", "Email", "Password"; the primary button "Create account"; a centred link "Already have an account? Log in" that opens Log in; then at the bottom "By continuing you agree to our Terms and Privacy Policy." as on Log in. Back returns to Welcome.
- Log in (`login.tsx`): Heading 1 "Welcome back". The line "New or returning, it's the same step." is removed. Google, the email step and the password step are unchanged. "New here? Create an account" stays on the password step and opens Create your account, with the email carried over through `authDraft`.
- Each of the two screens takes the other's place in the stack, so back from either one is Welcome (on the password step, back goes to the email step first).
- A new account still sees the consent screen before Quick setup (9.1, "Added after Phase 8").

**Quick setup (`onboarding.tsx`).** Title bar: back on the left, "Skip" on the right (15 / 600 `brand`). Side padding 24. Headline in Fraunces 34 / 38: "Make it yours." 8 below: "Three quick things. All optional, and you can change them later." 28 below: text field labelled "What should I call you?", prefilled with the account name. 24 below: label "Which language do you text in?" and a segmented control (accessibility label "Language") with "English", "हिंदी", "Hinglish". 24 below: label "What do you want help with?" and chips "Replying to texts", "Starting a chat", "Reading the signals", "Planning a date". A flexible gap, then the primary button "Continue".
Behaviour: everything is optional. Continue saves the name with `patchSettings`, the language with `patchOnboarding`, and the chosen help topics as the goal with `saveGoal` (several can be selected; join them with ", "). Skip calls `patchOnboarding` with only the timezone, as today. The platform question and the "How do you usually text?" question are gone. Hide the back button when the user is already signed in.

### 5.2 Reply home

Top to bottom:

1. Tab screen header: wordmark, allowance chip, avatar. Chip text: "10 left today" for the free plan, "0 left today" at zero, "Premium" for a paying user (proposed).
2. Greeting, padding 12 20 0. Heading 1 on two lines: "Hey Aman." with the name in `brand`, then "What's going on?". With no name: "Hey there." 8 below, 15 `textSecondary`: "Show me the chat. I'll help you with the reply."
3. Top block, 20 below the greeting. Exactly one of these, checked in this order:
   - The composer has text or a screenshot: nothing.
   - The user has never had a real reply (no successful generation on this account or device): the example card.
   - Nobody is selected and the user has a recent person: the pick up card.
   - Otherwise: the inspiration chips.
4. A flexible gap (min 16) that pins the rest low.
5. Person context chip row, 10 above the composer, when it applies.
6. Composer.
7. 12 below: the language button and "Get replies".
8. 12 below, centred, min height 44: lock icon 15 and "What Lovli keeps, and what it doesn't" in 13 / 600 `brand`. Opens the What Lovli keeps screen. This replaces the old "PRIVATE Read once, never saved. How it works" line and its accessibility label.
9. Bottom navigation.

**Example card** (shows only until the first real reply). A card with padding 14. Header row: the brand badge "Example chat" on the left and the link "Try an example" with arrow-right 16 on the right (14 / 700 `brand`, min height 44). Below, 8 apart: an incoming bubble on `bg`, "You've been acting different lately.", and right aligned the label "Lovli's pick" over the tinted bubble "Different in a good way or should I be worried? 😌". "Try an example" runs the existing sample flow (`/sample`): cached result, no network, no allowance used, shown with the new Writing and Your replies layouts.

**Pick up card** (returning user, nobody selected). A card. Section label "Picking up where you left off?". Row: avatar 44, the name in 17 / 700, and under it in 14 `textSecondary` "Last conversation: Saturday chai" (the title of the person's latest past timeline entry; with no timeline, show the stage line instead). 14 below, 8 apart: a tinted button "Continue with Aanya" (height 44, flex 1.4, 14.5) that selects the person, and a secondary button "Someone new" (height 44, flex 1) that opens the person sheet. "Recent person" is the person used in the last successful generation (store the id locally), falling back to the newest card.

**Inspiration chips.** Section label "Need a little inspiration?" and up to four chips: "Chat went dry", "Mixed signals", "Ask them out", "Improve my text". See decision 20 for what a tap does.

**Person context chip.** With a person selected: avatar 32, "Texting Aanya", "Change", and the caption "Using what you saved about her" (pronoun per decision 16). Tapping opens the person sheet. Selecting a person is optional, and the chip always says whose notes are in use. With nobody selected, shown only if the user has at least one saved person and the pick up card is not showing: a 32 `bg` circle with a 1px border and the user icon, "No one in particular", "Change", caption "Not using anyone's notes" (proposed).

**Composer.** `surface`, 1px `inputEdge`, radius 20, padding 14. Focused or keyboard open: 2px `brand` border.
- Text area: 16 / 24, min height 48, placeholder "Paste their last text or tell me what's happening..." in `textSecondary`. Grows to 6 lines, then scrolls inside.
- Action row, 12 below, 8 apart, two equal buttons: height 44, radius 14, `bg` fill, 1px `border`, icon 17 in `brand`, label 13 / 600. "Upload screenshot" (image-up) and "Paste a message" (clipboard). They sit side by side from 360 wide and stack at 320.
- With a screenshot: a row above the text area. The thumbnail is 60 by 76, radius 12, 1px `border`, showing the real image cropped to fill, accessibility label "Chat screenshot". At its top right a 22 `text` coloured circle with a white x 12, accessibility label "Remove screenshot", 44 hit area. Beside it: check icon 16 and "1 screenshot added" in 14 / 700 `positive`, and the inline link "Replace". The artboard also shows "Hinge chat · I can read this one" and changes the first action button to "Add another": see decisions 4 and 5 before building either.
- Paste reads the clipboard only when tapped. There is no automatic clipboard card. Pasted text is appended on a new line, as today.

**Language button.** Height 52, radius 26, `surface`, 1px `border`, padding 0 14, gap 6: globe 18 in `textSecondary`, the language name in 14 / 600, chevron-down 16 in `textSecondary`. Accessibility label "Reply language: Hinglish". Below 360 wide show the globe only. It opens a sheet titled "Reply language" (proposed) with the three options as radio rows. See decision 14.

**Get replies.** Primary, height 52, flex 1, label "Get replies" with arrow-right 18. Disabled until there is valid text or a screenshot. On tap it locks (loading dots and "Writing") and pushes `/replies`. On the free plan with nothing left, the button stays enabled and a tap opens the daily limit sheet instead (5.6). The old behaviour of pushing the paywall directly goes away.

Keyboard open: the composer, the language button and "Get replies" stay above the keyboard. Keep the current collapse approach (compact greeting, top block hidden) and the `useKeyboardVisible` hook.

### 5.3 Person sheet, "Who are we texting?"

A bottom sheet over Reply home. Title "Who are we texting?". Rows, min height 60, gap 12, 1px divider under each except the last:
- One row per saved person: avatar 40, name in 16 (700 when selected, 600 otherwise), second line in 13 `textSecondary` such as "Talking stage · 3 weeks" or "College friend". The selected person shows a 24 `brand` circle with a white check 14 on the right.
- "Someone new": a 40 circle with a 1px dashed `inputEdge` border and a plus 18 in `brand`, label 16 / 600 `brand`. Opens Add a person.
- "No one in particular": a 40 `bg` circle with a 1px border and the user icon 18 in `textSecondary`, label 16 / 600, second line "I won't use anyone's notes". Clears the selection.

12 below the list, a `bg` panel with radius 16 and padding 14: "Add this chat to Aanya's notes" in 15 / 600, second line "Off: I use what's saved, and save nothing new." and a switch, off by default for every new chat. Shown only when a person is selected. On state second line (proposed): "On: I'll suggest notes from this chat, and you approve each one." See decision 7.

16 below: primary button "Done". Selecting a row updates the selection and the sheet closes on Done or on a tap on the scrim. With more than five people the list scrolls inside the sheet. The same sheet is used from Ask Lovli and from the tool screens. From Ask Lovli the notes panel is hidden.

### 5.4 Writing your replies

`/replies` in its loading state. Title bar: no back button, title "Writing your replies", and "Cancel" on the right, which aborts the request and returns to Reply home with the input intact.

Body, side padding 20. 8 below the bar: Lovli's avatar at 36 and, beside it, "Reading the conversation" in 17 / 700 followed by the loading dots in `brand`, and under it in 13.5 `textSecondary` "For Aanya · Hinglish" (only the language when nobody is selected). The status line may step through the existing truthful stage labels from `buildGenerationStages`; strip any trailing ellipsis because the dots replace it. Make the status a polite live region so screen readers announce it.

24 below: skeletons in the shape of the result. First a `brandTint` block with radius 20 and padding 18, bars 12 apart: 34 percent wide in `skeletonOnTintStrong`, then 100 percent and 72 percent in `skeletonOnTint`, then a 44 high pill in `skeletonOnTint`. 12 below: a white card with bars at 26, 92 and 58 percent. 12 below: a white card with bars at 30 and 84 percent. All pulsing.

Pinned at the bottom, centred, 13.5 `textSecondary`: "This usually takes a few seconds."

Slow, timeout and failure states are in section 6.3.

### 5.5 Your replies

`/replies` after success. Title bar: back (returns to Reply home and keeps the selected person), title "Your replies", and on the right "9 left today" in 13 / 600 `textSecondary` (hidden for Premium).

Context line, 13.5 `textSecondary`, 12 below it: "For Aanya · Hinglish · replying to “Wouldn't you like to know 😏”". Leave out any part you do not have. The quoted part is the other person's last message and only appears when the input was pasted text that `parseChatText` can read.

**Lovli's pick.** A `brandTint` block, radius 20, padding 18. Top row: "Lovli's pick" in 13.5 / 700 `brand` on the left, the tone label ("Playful") in 12.5 / 600 `textSecondary` on the right. 10 below: the reply in 19 / 600, line 1.45. 16 below, 8 apart: primary button "Copy reply" with the copy icon (height 46, flex 1), secondary button "Edit" with the pencil icon (height 46, padding 0 16), and the icon button with the refresh icon, accessibility label "Regenerate this reply". Which reply is the pick: decision 2.

**Other ways to say it.** 20 below. Section label "Other ways to say it". Two white cards 10 apart. In each: the tone label ("Direct", "Sincere") in 12.5 / 700 `textSecondary`, the reply in 16 / 1.5, and on the right two plain icon buttons, copy and pencil, with the labels "Copy this reply" and "Edit this reply". Tone labels come from `reply_labels`, falling back to `REPLY_LABEL_FALLBACK`.

**Make Lovli's pick...** 20 below. Section label "Make Lovli's pick..." and four chips: "Funnier", "Shorter", "More flirty", "More natural". 8 below: "Each change uses 1 of your daily replies." in 13 `textSecondary`. A chip regenerates in the same language (decision 3).

**Why these replies work.** 16 below. A white card with padding 0 16. Header row, min height 56: "Why these replies work" in 16 / 700 and chevron-down 20 in `textSecondary`, collapsed by default, `accessibilityState` expanded. Expanded, the chevron flips and three blocks appear, each with a 1px `border` on top and padding 12 0: a 14 / 700 heading and a 15 / 1.55 paragraph.
- "What Lovli notices": `insight.noticing`, joined into sentences.
- "What this might mean": `insight.whats_going_on`.
- "What you could do next": `insight.wingman_advice`.
Keep `safeInsight`. When there is no valid insight, hide the whole card. The wording must stay hedged: Lovli never states what the other person thinks as a fact.

**Actions.** 12 below, two rows of min height 48 in 15 / 600 `brand`: bookmark icon and "Save this to Aanya's notes" (only with a person selected; saves the reply the user copied, or the pick if nothing was copied, through the existing `onSaveToMemory` path, then shows the success toast "Saved to Aanya's notes"), and message-dots icon and "Ask Lovli about this chat" (the existing `onAskLovli` handoff).

Copying shows the toast "Copied. Go send it." with a check icon. Keep the copy feedback, `postFeedback`, `reply_copied`, `reply_edited` and `tone_selected` events exactly as they are.

Not on this screen any more: the read card at the top, the Remembered chip, the Noted card, "More like this", the report action and the "Sounds like you" pill. See section 8.

### 5.6 Daily limit reached

A bottom sheet over Reply home with the input still in the composer and the chip reading "0 left today". Inside: a 48 circle in `cautionBg` with the clock icon 24 in `caution`. 14 below, in 24 / 30, 700: "That's today's 10 replies." 8 below, 15.5 `textSecondary`: "You get 10 more at midnight. Your message is still here, so you won't lose it." 8 below, 15.5 / 600: "Premium gives you unlimited replies." 20 below: primary "See Premium" (opens Premium with source `limit`, keep the `limit_reached` and `paywall_viewed` analytics) and the text button "Not now".
The server resets the count when the device's local date changes, so "at midnight" is true. The limit is 10 on the server today; read it from the usage object.

### 5.7 Ask Lovli

**Home (tab).** Top row, padding 4 10 0 20: Heading 1 "Ask Lovli" with "Help me with my situation." under it in 15 `textSecondary`, and on the right a plain icon button with the history icon, label "Past conversations". 24 below: Lovli's avatar at 32 and the line "Hey Aman. What's on your mind? No judgement, promise." in 16 / 1.55. 24 below: section label "Need a starting point?" and four rows, 8 apart (min height 48, radius 16, `surface`, 1px `border`, padding 10 14, 15 / 500, arrow-right 16 in `textSecondary`): "Why has the conversation suddenly changed?", "How do I ask them out naturally?", "Am I overthinking this?", "Should I give them some space?". A row starts a conversation with that text. A flexible gap. Then, when a person is in context, a pill (height 44, avatar 30) reading "About Aanya" and "Change", with a plain x button beside it labelled "Stop using Aanya's notes". "Change" opens the person sheet. With nobody in context and at least one saved person, the pill shows the user icon, "No one in particular" and "Change" (proposed), with no x button. Then the input row, 8 apart: a field (min height 52, radius 20, `surface`, 1px `inputEdge`, padding 14 16, 16 / 22) with the placeholder "Tell me what's happening..." and a 52 `brand` circle with a white arrow-up 22, label "Send". Bottom navigation below.

**Conversation (`/ask/chat`, no tab bar).** Title bar: back, "Ask Lovli", and a plain icon button with dots-horizontal labelled "Conversation options" (a small menu with "New conversation" and "Delete conversation", both proposed; deleting asks first with a dialog titled "Delete this conversation?", body "This can't be undone.", buttons "Cancel" and "Delete", also proposed, and the trash buttons on the history screen use the same dialog). Under it, when a person is in context: user icon 15, "Using Aanya's notes" in 13 `textSecondary`, and the inline link "Remove". Messages are 20 apart. The user's message is a `brand` bubble on the right. Lovli's answer has the avatar at 32 on the left and plain paragraphs in 16 / 1.6, 12 apart, with no bubble. Under Lovli's latest answer, indented 44, follow up pills (min height 44, pill, `surface`, 1px `border`, 14 / 600 `brand`): the artboard shows "Write me a reply" and "Should I give it space?". See decision 9. "Write me a reply" opens Reply home with the same person selected.
A message that failed to send: a right aligned bubble with `surface` fill, a 1.5px `negative` border and `text` colour, and under it the alert-triangle icon 15 and "Not sent. Tap to retry" in 13 / 700 `negative`, min height 44. Input row as on the home, placeholder "Message Lovli...". While waiting, show the loading dots beside Lovli's avatar. Keep the existing `deliver`, `send`, `retry` logic, the pending handoff through `ASK_PENDING_KEY`, and the person id passed to `askLovli`.

**Past conversations (`/ask/history`).** Title bar: back, "Conversations". A full width secondary button of height 48 with the plus icon: "New conversation". 16 below: a grouped list with rows of min height 64. Each row: the title in 16 / 600 on one line with an ellipsis, under it in 13 `textSecondary` "About Aanya · Today" or "No one in particular · Last week", and a plain trash icon button labelled "Delete this conversation". 12 below the list: "Titles only. Open a conversation to read it." Empty state in section 6.4. The backend keeps one thread today: decision 8.

### 5.8 People

**Your people (tab).** Top row: Heading 1 "Your people" with "The little things that matter." under it, and on the right a secondary button of height 44 with the plus icon, "Add person". 20 below, cards 12 apart (radius 20, padding 16). In each card: avatar 48, the name in 18 / 700, a line in 14 `textSecondary` such as "Talking stage · 3 weeks" or "College friend · it's complicated", and chevron-right 18. 12 below: small pills (height 30, `bg` fill, padding 0 10, 13 / 500, icon 14 in `textSecondary`), for example calendar icon with "Birthday: 9 August" and heart icon with "Loves chai". 12 below: "Last chat with Lovli: 2 days ago" in 13 `textSecondary`. Under the list: "Only you can see this. You choose what gets saved." in 13 `textSecondary`. Empty state in section 6.4. Data mapping and gaps: decision 21.

**Person profile (`memory/[id]`).** Title bar: back, no title, "Edit" on the right. Header: avatar 64, the name in 28 / 34, 700, and the stage line in 15 `textSecondary`. 16 below, 8 apart, both height 46 and flex 1: primary "Get a reply" (opens Reply home with this person selected) and secondary "Ask Lovli" (opens Ask Lovli with this person in context). Then sections 20 to 24 apart:
- "About her": a grouped list with a title on the left and a value on the right, for example "Met on Hinge" with "Mumbai", "Birthday" with "9 August", "First date" with "21 June". Show only rows that have data.
- "The little things": a grouped list of saved facts, one per row, each with the second line "Added by you".
- "Lovli noticed": a `brandTint` card with radius 18 and padding 16. The guess in 15.5 / 500 ("She often replies late at night."), 4 below in 13 `textSecondary` "A guess from your chats, not a fact. It's only saved if you keep it.", and 12 below two secondary buttons of height 44: check icon "Keep" and x icon "Not true". One card per pending guess. A guess is never stored as a fact until the user keeps it. Hide the section when there is nothing pending.
- "Your story so far": a card with the timeline. Each item has a 10 dot (filled `brand` for the past, a 2px `brand` ring for upcoming), a title in 15 / 600 and a line in 13 `textSecondary` such as "12 June", "21 June · Blue Tokai" or "Coming up · 9 August". Items are 14 apart.
- A grouped list with one row: "Let new chats suggest notes", second line "Off: nothing new is saved from replies", and a switch.
- A text row in `negative` with the trash icon: "Delete Aanya and everything saved". It opens the confirmation dialog in section 6.4.

**Add a person (`memory/add`, and edit).** Title bar: back, "Add a person" ("Edit person" when editing, proposed). Fields 20 apart:
- "Name", placeholder "Their first name".
- "Where are things?" with "Optional", and chips "Just matched", "Talking stage", "Dating", "It's complicated" (single select, tap again to clear).
- "How did you meet?" with "Optional", placeholder "Hinge, college, a friend...".
- "Birthday" with "Optional", placeholder "Day and month".
- "Notes" with "Optional", multiline, placeholder "Anything worth remembering".
10 below: "Only what you type here is saved." A flexible gap, then the primary button "Save person" ("Save changes" when editing, proposed).
Editing must send only the fields this form owns. Older cards carry fields the new form does not show (likes, dislikes, communication style, inside jokes, important dates, best approach, boundaries, goal). Never clear them.

### 5.9 More tools

**Grid (tab).** Heading 1 "More tools" and under it "For when you need more than a reply." 20 below: a two column grid, 12 gap (one column below 340 wide). Each card: radius 18, padding 16, min height 132, a 40 tile with radius 12 in `brandTint` holding a 20 icon in `brand`, then the title in 16 / 700 and a line in 13.5 `textSecondary`.

| Tool | Line | Icon | Replaces |
|---|---|---|---|
| "Decode the chat" | "Understand the conversation." | search | Decode the situation, Read the signals, The other side |
| "First message" | "Start with confidence." | pen-line | New entry point |
| "Red flag check" | "Spot unhealthy patterns." | flag | Red flag check |
| "Plan a date" | "Make your next move." | calendar | What should I do? |
| "Improve my text" | "Make your draft sound better." | pencil | Glow up my reply |
| "Resolve a conflict" | "Find the right words." | handshake | Settle the fight, Fair verdict |

Breakup clarity is not carried over as its own tool. It is reachable through Ask Lovli. The section labels, the rose accent on the red flag card, the Recent strip and the Premium row on this screen are gone. Backend mapping: decision 10.

**Tool input** (drawn for Decode, shared by all six). Title bar: back and the tool name. 15 `textSecondary` intro: "Show me the chat and I'll tell you what I see in it." 20 below: the person context chip, then the same composer as Reply home (text area min height 72 here), then the language button and the primary button "Decode it" with arrow-right. Pinned at the bottom: the lock link "What Lovli keeps, and what it doesn't". While it runs, reuse the Writing layout with the tool's own status label.

**Tool result** (drawn for Decode). Title bar: back and the tool name.
- A white card with radius 18 and padding 18: "Overall read" in 13.5 / 700 `textSecondary`, then the headline in 24 / 30, 700 ("Mixed, leaning open."). 14 below, a three segment meter: three equal bars 6 high with radius 3, 6 apart, with labels under them in 12: "Not much", "Mixed", "Interested". The active segment is `brand` with a 700 `text` label. The others are `border` with 500 `textSecondary` labels. 12 below: "Based on this chat only. I can't know what she's thinking." in 13 `textSecondary`. The meter is qualitative. Never show a percentage or a score.
- "Good signs": rows 10 apart, each with a check icon 18 in `positive` and text in 15 / 1.5.
- "Worth watching": rows with the alert-triangle icon 18 in `caution`.
- "What you could do next": a white card with a 15.5 / 1.55 paragraph.
- A flexible gap, then the primary button "Write me a reply" (opens Reply home with the same chat and person) and, 4 below, a text button with the bookmark icon: "Save to Aanya's notes" (only with a person selected).

Decode mapping from `DecodeResult`: `vibe_headline` is the headline; `vibe_label` picks the segment ("Not into it" is "Not much", "Mixed signals" is "Mixed", "Leaning interested" is "Interested"); `positive_signs` are Good signs; `watch_outs` are Worth watching; `next_move.wingman` is What you could do next. `whats_really_going_on` and `next_move.likely_outcome` have no place in the drawn result: put `whats_really_going_on` as a first paragraph in "What you could do next" only if Aman agrees, otherwise leave both out and say so in the report.

Feature mapping from `FeatureResult` for the other tools: `verdict` is the headline in the "Overall read" card with no meter; points with tone `positive` are Good signs, tone `warning` are Worth watching, tone `neutral` go under a third label "Also worth knowing" (proposed) with the info icon in `textSecondary`; `actions` are What you could do next; `replies` render as the white reply cards from 5.5 with copy and edit.

Keep all existing safety behaviour in the red flag check: the four verdict tiers, the support first actions in the safety tier, and the tier aware Ask Lovli handoff (`askSuffixSevere`). Remove the flag emoji from that tool's intro, since emoji now live only inside message text.

Copy for the five tools that are not drawn, all proposed:

| Tool | Intro | Button | Placeholder |
|---|---|---|---|
| First message | "Tell me about them and I'll help you start." | "Write it" | "Paste their profile or tell me about them..." |
| Red flag check | "Tell me what happened and I'll tell you what I see." | "Check it" | "Paste the chat or tell me what happened..." |
| Plan a date | "Tell me where things are and I'll help you plan the next step." | "Plan it" | "Paste the chat or tell me where things are..." |
| Improve my text | "Paste your draft. I'll keep your voice and make it land better." | "Improve it" | "Paste the text you want to send..." |
| Resolve a conflict | "Show me what happened and I'll help you find the words." | "Help me fix it" | "Paste the chat or tell me what happened..." |

### 5.10 Lovli Premium (`paywall.tsx`, modal)

Top row, padding 0 10 0 20: "Lovli Premium" in 14 / 700 `brand` on the left and a plain x button labelled "Close" on the right. Side padding 24. 12 below: "Overthinking every text." in 16 `textSecondary` with a strike through line in `negative`. 6 below, Fraunces 40 / 44: "Always know" then a line break and "what to say." 24 below, 12 apart, three rows, each a 28 `brandTint` circle with a check 15 in `brand` and text in 16 / 1.4:
- "Unlimited replies, every day"
- "All six tools, as often as you like"
- "Notes for everyone you're talking to"

A flexible gap (min 24). Two plan cards 10 apart, a radio group labelled "Plan":
- Yearly, selected by default: `brandTint` fill, 1.5px `brand` border, radius 18, padding 16. A 24 `brand` circle with a white check 14. "Yearly" in 16 / 700 with the positive badge "Save 27%". Under it "About ₹292 a month" in 13.5 `textSecondary`. On the right "₹3,499" in 19 / 700 and "per year" in 13 `textSecondary`.
- Monthly: `surface` fill, 1px `border`. A 24 ring with a 1.5px `inputEdge` border. "Monthly" in 16 / 600. On the right "₹399" and "per month".

16 below: primary button "Start 7-day free trial". 10 below, centred, 13 `textSecondary`: "Free for 7 days, then ₹3,499 a year. Renews every year until you cancel. Cancel anytime in Settings, under Subscription." With Monthly selected the same sentence reads "then ₹399 a month. Renews every month". Then a centred row of links (13.5 / 600, min height 44): "Restore purchases", "Terms", "Privacy".

Payments are off today (`flags.PAYMENTS_ENABLED` is false and the button joins a waitlist). Do not show a trial button or renewal terms that are not true. Follow decision 19. The five item benefit list and the "BEST VALUE" tag go away. There is no "better AI" claim anywhere.

### 5.11 Profile and settings (`settings.tsx`)

Title bar: back, "Settings". Then:
- A card: avatar 48, the name in 17 / 700, the account email in 14 `textSecondary`, and a neutral badge "Free" (or "Premium").
- "Preferences": "Name" with the value and a chevron; "Reply language" with the value and a chevron; "Notifications" with a chevron.
- "Subscription": "Lovli Premium" with the second line "You're on the free plan" and a chevron (opens Premium); "Restore purchases".
- "Privacy": "What Lovli keeps" with the second line "See and control what's saved" and a chevron; "People notes" with a chevron (opens the People tab); "Delete my data" with a chevron (opens What Lovli keeps).
- "Support": "Help and support", "Terms", "Privacy policy", each with a chevron.
- A last group with leading icons: log-out icon and "Log out"; trash icon and "Delete account" with a `negative` title.

"Name" opens a sheet with a text field and saves with `patchSettings`. "Reply language" opens the language sheet. "Notifications" opens a new screen holding the three existing toggles with their labels, permission prompts and logic unchanged ("Date & birthday reminders", "Weekly check-in from Lovli", "Show details in notifications"), plus the existing hint under them. Keep log out, the delete account flow with its typed DELETE confirmation, and every bit of the current logic. Rows the current screen has and the design does not: decision 17.

### 5.12 What Lovli keeps (`settings/privacy.tsx`)

Title bar: back, "What Lovli keeps". Headline in Fraunces 28 / 32: "You decide what stays." 8 below: "Here's each kind of thing you share, and what happens to it." 16 below, one white card with padding 2 16 and five blocks separated by 1px dividers, each with padding 14 0: a title in 15.5 / 600, a line in 13.5 `textSecondary`, and a retention line in 13 / 700.

| Title | Line | Retention line |
|---|---|---|
| "Screenshots you upload" | "Used to read the chat and write your replies." | to be confirmed |
| "Messages you paste or type" | "Used to write your replies." | to be confirmed |
| "Replies Lovli writes" | "Shown to you. Kept in history only if history is on." | to be confirmed |
| "Ask Lovli conversations" | "Kept so you can come back to them. Delete any time." | to be confirmed |
| "People notes" | "Only what you add or choose to keep." | "Kept until you delete it" in `positive` |

The four unconfirmed lines are placeholders in the design, shown in `caution`. They must never ship as placeholders and you must not make up a period. Decision 18 says how they get filled.

20 below: section label "Your controls" and a grouped list of switches: "Keep my reply history" (on), "Use People notes when writing replies" (on), "Let chats suggest new notes" with the second line "You approve each one before it's saved" (off). Decision 7.

20 below, 10 apart, two full width buttons of height 48: secondary "Delete reply history" with the trash icon (calls `deleteAllGenerations` after a confirmation dialog) and destructive "Delete all my data" with the trash icon (the existing delete memories flow: every person, saved result, learned style and the Ask Lovli thread, with the typed DELETE confirmation).

The confirmations are not drawn. Proposed strings, replacing the current "memory" wording. Delete reply history, dialog: title "Delete reply history?", body "This removes your saved replies and results. Your people and their notes stay. This can't be undone.", buttons "Cancel" and "Delete". Delete all my data, sheet: title "Delete all your data?", body "Every person, note, saved reply and Ask Lovli conversation is removed for good. This can't be undone. Type DELETE to confirm.", button "Delete everything", and afterwards the toast "All your data is deleted." The delete account sheet keeps its current strings.

Reply home and the tool screens link here, so build this screen in Phase 3.

This screen replaces `PrivacySheet`. Delete that component when nothing uses it.

## 6. States

From the States board. Input is always preserved when something fails.

### 6.1 Screenshot upload

Each state lives inside the composer. The thumbnail row sits above the text area: the thumbnail, then a column with a status in 14 / 700, a line in 13 `textSecondary`, and inline link buttons.

| State | Thumbnail | Status | Line | Links |
|---|---|---|---|---|
| Uploading | `thumbBusyOverlay` with `brand` loading dots | "Uploading screenshot" in `text` | "Almost there" | "Cancel" |
| Reading the screenshot | same overlay and dots | "Reading your screenshot" in `text` | "Checking I can see the messages" | "Cancel" |
| Added | remove control | "1 screenshot added" in `positive` | "I can read this one" | "Replace" |
| Several added | three thumbnails, each with a remove control | "3 added" in `positive` | "In order" | none |
| Upload failed | `thumbFailedOverlay` with alert-triangle 20 in `negative` | "Upload failed" in `negative` | "Your note is still here" | "Try again", "Remove" |
| Can't read it | remove control | "I couldn't read this one" in `caution` | "Try a clearer screenshot, or paste the text" | "Replace", "Paste text" |

Two states have no thumbnail and show a banner inside the composer, 10 below the text area, with the action row still visible under it:
- Unsupported file, error banner: "That file type won't work" and "Use a PNG or JPG screenshot, or paste the text."
- Screenshots unavailable, caution banner: "Screenshots aren't working right now" and "You can still paste or type the message."

What can be built against today's backend and what cannot: decisions 4 and 5. The current oversize check and its toast stay, in the new toast style.

### 6.2 Text input

| State | What shows |
|---|---|
| Empty | Placeholder. "Get replies" disabled |
| Text only, ready | "Get replies" enabled |
| Long conversation | The text area grows to 6 lines, then scrolls inside |
| Keyboard open | 2px `brand` border. The language button and "Get replies" sit above the keyboard |
| Generating, button locked | The action row is hidden. "Get replies" shows white loading dots and "Writing" |
| Clipboard empty | Toast with the clipboard icon: "Nothing to paste yet. Copy their message first." |
| Offline | Caution banner inside the composer under the text: "You're offline" and "Your message is saved here. Try again when you're back online." "Get replies" disabled |
| Invalid input | 1px `negative` border and, under the text, alert-triangle 15 with "Give me a bit more. Paste their message or describe what happened." in 13 / 600 `negative`. "Get replies" disabled |

Invalid means fewer than three characters that are not spaces and no screenshot. Show the message when the field loses focus, not on every keystroke. Offline needs connectivity state: decision 24. Elsewhere in the app the offline banner reads "You're offline" and "I'll be ready when you're back."

### 6.3 Generation errors

Banners with inline link buttons. After a failed generation, pop back to Reply home and show the banner directly above the composer, with the text and screenshots still there.

| When | Variant | Title | Body | Links |
|---|---|---|---|---|
| The request reached Lovli and failed | error | "That didn't work" | "Nothing was used from your daily replies. Your message is still here." | "Try again" |
| The request never reached Lovli | error | "Couldn't reach Lovli" | "Check your connection. Your message is still here." | "Try again" |
| Still waiting after about 10 seconds, on the Writing screen under the status row | info | "Still working on it" | "This is taking longer than usual." | "Keep waiting", "Cancel" |
| The client timeout fired | error | "It took too long" | "Your message is saved. Try again, or shorten the chat." | "Try again" |
| A server error (5xx) | error | "Something went wrong" | "It's on our side, not yours. Your message is saved." | "Try again", "Get help" |
| Photo permission denied, on Reply home | caution | "Lovli can't see your photos" | "Allow photo access in your phone's settings, or paste the text." | "Open settings", "Paste text" |
| A payment failed, on Premium above the button | error | "Payment didn't go through" | "You haven't been charged. Check your payment method and try again." | "Try again" |

A failed generation uses no reply from the allowance and keeps the input. Before you ship the sentence "Nothing was used from your daily replies", confirm in `backend/server.py` that the daily count only goes up after a successful generation. If a failure can use a reply, stop and report it. A daily limit error from the server opens the limit sheet, not a banner. These banners replace the current error toasts in the reply flow.

### 6.4 Empty states, confirmation, success

| Where | Icon | Title | Body | Button |
|---|---|---|---|---|
| People, no people yet | users | "No one here yet" | "Add someone you're talking to and I'll remember the little things." | plus icon, "Add person" |
| Conversations, none yet | message-dots | "Nothing here yet" | "Ask me about a situation and it'll show up here." | "Ask Lovli" |
| Reply history, none | history | "No replies yet" | "Your past replies will show up here if you keep history on." | "Get a reply" |

Delete a person, dialog: title "Delete Aanya?", body "This removes her notes and timeline. Your past replies stay in history. This can't be undone.", buttons "Cancel" and "Delete" (filled `negative`). Pronoun per decision 16.

Success banner or toast after saving to a person: "Saved to Aanya's notes". After copying a reply: "Copied. Go send it."

## 7. Rules

Responsive:
- The content column is fluid from 320 to 430 wide. Side padding 20, or 16 at 320.
- "Upload screenshot" and "Paste a message" sit side by side from 360 up, and stack at 320.
- The language button shows the globe only below 360.
- The tools grid is two columns from 340, one column below.
- No fixed heights on cards. Screens scroll. The composer and the main button stay above the keyboard.
- Tablet and desktop: centre a 480 column on ivory. Do not stretch cards. (`supportsTablet` is true, so this applies on iPad.)
- The artboards have no status bar or device frame. Add real safe area insets.

Accessibility:
- All text pairs pass 4.5:1 with the tokens above. Do not introduce new colour pairs.
- Inputs and unselected radios use `inputEdge`, not the decorative border.
- Every state has text or an icon, never colour alone.
- Tap targets are 44 or more, including the remove control on thumbnails.
- Focus ring for keyboard and web: 2px `brand`, 2px offset.
- Loading dots and the skeleton pulse stop under reduced motion.
- Text scales. Headings wrap. Nothing truncates except single line metadata.
- Every icon only control has an accessibility label (the labels are given per screen above). Decorative icons are hidden from assistive tech. Switches, radios, tabs and the expandable insight card expose their role and state.

Behaviour:
- "Get replies" is disabled until there is text or a screenshot, and locks while writing.
- A failed generation uses no reply from the allowance and keeps the input.
- Selecting a person is optional. The chip always says whose notes are in use.
- The example card shows only until the first real reply.
- Returning users see the pick up card if there is a recent person, otherwise up to four situation chips.
- Language is remembered from setup and changed from the button beside "Get replies".
- The clipboard is read only on tap. No automatic clipboard card.
- A guess about a person is never stored as a fact until the user keeps it.

## 8. In the app today, not in the redesign

These exist in the current code and have no place in the artboards. The default is listed for each. Do not delete server side behaviour, only the UI named here.

Removed with the redesign:
- The whole intent step of the Reply flow: "How are you feeling?", "Anything Lovli should know?", "What do you want?", "How should it land?", the reply language chips and the "Write it for me" button. Stop sending `feeling`, `intent` and `outcome`. Keep sending `goal`, `vibe` (the stored default) and `platform` (the stored value, or the current fallback), because the endpoint still needs them. Remove `LAST_INTENT_KEY` usage.
- On the results: the read card above the replies (its content moves into "Why these replies work"), the Remembered chip, the Noted card (its job moves to "Lovli noticed" on the person profile), "More like this", the report action, and the "Sounds like you" pill.
- On More: the three section labels, the Recent strip, the Premium row, and the separate cards for Read the signals, The other side, Fair verdict and Breakup clarity.
- On Welcome: the icon, the platform tags, the sample chat button and the "Read once, never stored" line. On Splash: the tagline.
- In onboarding: the platform question and the texting style question.
- In Settings: the "Default vibe" row. The stored value is still sent.
- The glass tab bar, `AmbientGlow`, `GlassCard`, every `LinearGradient` and `BlurView`, the lavender, amber, pink and sky accents, and uppercase section labels.
- These strings, everywhere: "Read once, never saved", "Read once, never stored", any use of "Pro" as the plan name (it is "Premium" now), "reads" as the unit (it is "replies"), and "memory" or "memories" as the user facing name for saved people (it is "people" and "notes").

Kept, with a place the design did not draw (decision 17 and 21): the notification toggles, Face ID lock, hide chats in the app switcher, the learned style screen, the "I'm dating" preference, adding a moment to a person's timeline, and editing or removing a saved fact.

## 9. Open decisions

Each row has a default. Build the default unless Aman has changed it. "Backend" means the design assumes something the API does not do today: do not change `backend/` for these unless Aman says to, and say in your report what the interim costs.

| # | Topic | The design shows | Today | Default |
|---|---|---|---|---|
| 1 | Reply flow | Home goes straight to replies | Home, then an intent step, then replies | Remove the intent step as in section 8 |
| 2 | Which reply is Lovli's pick | One pick and two alternatives | Three replies with labels, no pick marked. The app emphasises the middle one | The pick is `replies[1]`, or `replies[0]` if there is only one. The other two are the alternatives in their original order |
| 3 | "Make Lovli's pick..." chips and the regenerate button | They change the pick only | `startGeneration(toneHint)` regenerates all three and uses one reply | Reuse `startGeneration` with the chip as the tone hint. The whole set refreshes. Regenerate calls it with no hint. Both use one reply, as the screen says |
| 4 | Several screenshots | "Add another", "3 added", "In order" | The endpoints take one image | Backend. For now one screenshot. Build the thumbnail row so it can hold several. The first action button stays "Upload screenshot" and replaces the current one. Do not show "Add another" |
| 5 | Reading a screenshot before sending | "Reading your screenshot", "I can read this one", "Hinge chat", "I couldn't read this one" | The image is only read during generation. No platform detection | Backend. Build Uploading (while the image is picked and compressed), Added, Upload failed, Unsupported file, Screenshots unavailable and Photo access declined. Do not show "I can read this one" or a platform name. Do not build Reading or Can't read it yet |
| 6 | "Lovli noticed" on the person profile | Pending guesses with Keep and Not true | `suggested_facts` come back with a generation and are shown once on the results | Keep pending guesses on the device per person (a new storage key, cleared on logout and by the delete flows). Keep writes the fact with `patchMemoryCard`. Not true drops it |
| 7 | Notes switches | Per chat "Add this chat to Aanya's notes" (off), per person "Let new chats suggest notes", and three controls on What Lovli keeps | No such fields | Store the switches on the device. When suggestions are off for the chat, the person or globally, discard `suggested_facts`. When "Use People notes when writing replies" is off, do not send `memory_card_id`. "Keep my reply history" needs the backend to stop storing generations: hide that switch, and the words "only if history is on", until it exists. Style learning events are not affected by these switches unless Aman says so |
| 8 | Ask Lovli history | Several conversations with titles, per conversation delete, "New conversation" | One thread, synced with `/ask-thread` | Build a small conversations store behind an interface, backed by device storage, with the open conversation still synced to `/ask-thread`. Title is the first user message, cut to one line. Clear it on logout and in both delete flows. Moving it to the backend is a follow up |
| 9 | Follow up pills in Ask Lovli | "Write me a reply", "Should I give it space?" | The endpoint returns only the reply text | Show one fixed pill, "Write me a reply", under Lovli's latest answer. No generated suggestions |
| 10 | Tools and the backend | Six tools | `/decode` and seven feature ids | Decode the chat uses `/decode`. Red flag check uses `red_flag_check`. Improve my text uses `glow_up_reply`. Resolve a conflict uses `settle_the_fight`. Plan a date uses `what_should_i_do` with the goal "Plan a date" plus what the user typed. First message has no backend prompt: run it through `/generate-replies` with the note "Situation: first message to someone new." and show the result on Your replies. Report plainly how good the output of the last two is. Leave the unused feature ids in the backend alone |
| 11 | Copy for the five tools that are not drawn | "All six share the pattern" | Old copy in `feature-config.ts` | The proposed strings in 5.9, with status labels for the Writing state rewritten in the same plain voice |
| 12 | Reply history | An empty state, a "Keep my reply history" switch and a "Delete reply history" button. No list screen | A Recent strip on More | Remove the Recent strip. Build the empty state component and the delete button. Do not build a history list until Aman says where it lives |
| 13 | Sign in | Apple, Google, email with one field | Google and email with password. No Apple | Hide Apple. Keep Google. "Continue with email" goes to the password step with the address filled in. Apple's review rules may require Sign in with Apple when Google sign in is offered, so check that before submitting to the App Store |
| 14 | Languages | "English", "हिंदी", "Hinglish" | "English", "Hinglish", "Hindi + English mixed" | Show "हिंदी" for the stored value "Hindi + English mixed" and send the stored values unchanged. Report what that option tells the model to write. Changing the language from the button beside "Get replies" saves it as the new default with `patchSettings` |
| 15 | App icon and splash | A cobalt square with "L." and an ivory splash | The current icon, and a rule in `CLAUDE.md` that the brand mark is the wordmark only | Generate the icon, adaptive icon, splash and favicon from the spec in section 2 into a preview folder and stop for Aman to look. Replace the real assets and update the `CLAUDE.md` line only after he says yes |
| 16 | Pronouns | "her" in several strings | No gender is stored per person. There is an "I'm dating" preference (Women, Men, Everyone), default Women | Derive the pronoun in Lovli's own strings from that preference: her, him or them. Text that comes from the model, such as a "Lovli noticed" guess, is left as written. Keep the preference editable (decision 17) |
| 17 | Settings rows the design does not show | See 5.11 | Default vibe, I'm dating, Your style, three notification toggles, Face ID lock, hide chats in the app switcher | Notification toggles move to the Notifications screen. "Lock with Face ID" and "Hide chats in app switcher" stay as two switch rows in the Privacy group, under "What Lovli keeps". "I'm dating" stays under Preferences. "Your style" becomes a row at the bottom of What Lovli keeps, "What Lovli has learned about how you write" (proposed), opening the existing screen. "Default vibe" is removed |
| 18 | Privacy copy | Four retention lines marked to be confirmed | Not written down anywhere | Phase 0 produces a retention audit from the backend code. Aman writes or approves the four lines. Keep all retention lines in one constants file. A line that is not confirmed yet renders nothing, and the job is not done until all four are confirmed. The design also leaves out the style learning events, which store reply text: propose a sixth block for them in the audit |
| 19 | Premium while payments are off | "Start 7-day free trial" and renewal terms | The button joins a waitlist | While `PAYMENTS_ENABLED` is false: button "Join the Premium waitlist", line under it "Premium isn't open yet. Join the list and I'll tell you when it opens." (both proposed), then the existing confirmation restyled. The drawn button and legal line render only when the flag is true. Also confirm the trial length and that "Notes for everyone you're talking to" is a real Premium limit |
| 20 | Reply home details that are not drawn | Chips, language button | | A chip tap selects it (single select) and sends it as the situation through `buildUserNote`. "Improve my text" opens that tool instead. The chip row when nobody is selected, the language sheet and the "Premium" chip are as described in 5.2 |
| 21 | People data | "Last chat with Lovli", "Added by you", "First date" row, a birthday field | No last used time, no source on facts, no birthday field | Birthday is saved as a timeline entry titled "Birthday" with the next real date and `upcoming` true, so reminders keep working, and shown as "Birthday: 9 August". "Last chat with Lovli" comes from a time stored on the device at each generation, and is hidden when unknown. "Added by you" shows only on facts added in this version or later (track the source on the device), otherwise no second line. The About list shows "Met on" and "Birthday" only. Keep the add a moment sheet behind a text button "Add a moment" under the story card, and let a fact row open an edit and remove sheet (both proposed) |
| 22 | Support | "Help and support", "Get help" | No support destination in the app | Do not guess an address. Until Aman gives one, leave out the "Help and support" row and the "Get help" link, and say so in the report |
| 23 | Route names | "People" | Routes named `memory` | Keep the routes. Change only what the user sees |
| 24 | Offline state | A banner and a disabled button | No connectivity check | Add `@react-native-community/netinfo` with `npx expo install`. It needs a new dev build |
| 25 | Feedback signals | Not drawn | Report action and "More like this" send learning events | Remove the UI. The copy, edit and tone chip events stay |
| 26 | Example before sign in | Not on Welcome | "Try with a sample chat" on Welcome | Follow the design. The example lives on Reply home |

### 9.1 Decided after Phase 0 (2026-12-06)

Aman's decisions after the Phase 0 report. Where this list differs from anything above it, this list wins. Strings here are exact and approved, not proposed.

Changes to the spec:

1. Language (decision 14). The third option is labelled "Hindi" in Latin script everywhere, not "हिंदी". The stored value stays "Hindi + English mixed" and is sent unchanged. That option makes the model write Hindi in Roman script, never Devanagari. Keep the Devanagari font helper for pasted chats.
2. Stage. The person form reads and writes `relationship_stage`. Display `relationship_stage` first and fall back to `stage`. Show a duration only on cards that already have `stage_duration`.
3. Copy.
   - People footnote: "Private to your account. You choose what gets saved." (replaces "Only you can see this. You choose what gets saved.")
   - Notes switch, off, in the person sheet: "Off: I use what's saved, and add nothing new."
   - Delete reply history, dialog body: "This removes your saved chats, replies and results. Your people, their notes and what Lovli has learned about how you write all stay. This can't be undone."
   - Delete all my data, sheet body: "Every person, note, saved reply and Ask Lovli conversation is removed for good, along with what Lovli has learned about how you write. Your account stays. This can't be undone. Type DELETE to confirm." Toast afterwards: "Your saved data is deleted."
   - Premium, third benefit: "Ask Lovli as often as you like", until a real limit on people exists.
   - Learned style screen: say "copy and edit", not "copy, edit, and skip".
   - "It's only saved if you keep it." stays. Pending guesses live on the phone only, at most 3 per person, and are dropped after 14 days.
4. Retention lines, kept in `src/constants/retention.ts`. All confirmed.
   - "Screenshots you upload": "Not saved by Lovli"
   - "Messages you paste or type": "Kept with your reply history until you delete it"
   - "Replies Lovli writes": the description becomes "Shown to you and kept in your reply history." Retention: "Kept until you delete your reply history"
   - "Ask Lovli conversations": "Kept until you delete them"
   - "People notes": "Kept until you delete it" (unchanged)
   - A sixth block, "How you write": line "Replies you copy or edit, used to match your style. Pause or reset any time." Retention: "Kept until you reset it or delete your data"
   - Footnote under the card: "To write your replies, what you share is sent to our AI provider."
5. Delete both cached image copies (the picked image and the compressed JPEG) from the app cache when a draft is sent, cancelled or cleared, so the screenshot line is true on the phone too.
6. Clear `ReplyDraftContext` on logout and on account deletion.
7. The rule in sections 6.3 and 7 now reads: a failure the server reports uses no reply. Never show "Nothing was used from your daily replies" after a cancel, a timeout or a dropped connection. After a cancel or a timeout, refetch `/usage` so the allowance chip is right.

Approved defaults from the Phase 0 report:

- Reply draft and cancel. `src/context/ReplyDraftContext.tsx` sits in `app/_layout.tsx` above the Stack and owns the request. `generateReplies`, `decodeSituation` and `runFeature` take an optional abort `signal`. Cancel aborts, ignores a late response, shows no banner and pops back with the input intact. The same context carries every "Write me a reply" and "Get a reply" handoff. Chat text never goes in a route param, which also replaces the `draft` param on `feature/[id]`.
- Error mapping for 6.3. A 503 or a 4xx shows "That didn't work". Any other 5xx shows "Something went wrong". A 413 shows the composer's "Upload failed" state. A client timeout shows "It took too long". No response shows "Couldn't reach Lovli". A 429 opens the limit sheet.
- Ask Lovli history (decision 8). The server holds only the most recently used conversation. Deleting that one on the phone also calls `DELETE /ask-thread`. The other conversations live only on the phone.
- Example card. "Never had a real reply" is a flag on the device.
- "Save this to Aanya's notes" keeps the existing timeline write and may save the pick when nothing was copied.
- Deleting a person uses the untyped dialog on the profile, as drawn.
- The Android adaptive icon background changes together with the icon, after decision 15 is approved. Splash background and light interface style change in Phase 1.
- Old font packages: stop loading them in Phase 1, uninstall them in Phase 8. The Fraunces display file is downloaded from its official release into `mobile/assets/fonts/`.
- One composer everywhere. Every screen compresses the image and checks it against the server's 6 MB limit.
- `yarn lint:copy` does not check spaced hyphens, so check them by hand in every phase.
- Ask Lovli retry passes the person id.
- Remove the `usage.daily_limit ?? 8` fallback. Read the limit from the usage object.
- Remove "Your chats stay yours." from the lock screen.
- Removing the Recent strip keeps `listRecentResults` and `getGeneration` in `src/api` and drops the `gen` param handling.
- The 10 second point for "Still working on it" lives in one constant while Aman checks the Railway logs.
- Aman adds the Google logo file before Phase 2.
- The backend fix for abandoned and timed out requests is a separate branch off main. It is not part of `ivory-cobalt`.

What the backend fix asks of the mobile branch (from its hand-over note, read 2026-12-06):

- Phase 3. Cancel must abort the HTTP request itself, with an `AbortController` signal on the call. Leaving the Writing screen is not enough: the backend only skips the count when the connection closes.
- Phase 4. `askLovli` in `src/api/endpoints.ts` adds `client_local_date: getClientLocalDate()` to the request body, as the other three calls already do. The field is optional on the server.
- After the fix the server counts only on a 200, answers a slow model with its usual 503 at 45 seconds, and skips the count when the client has gone. One gap stays: a connection that drops just after the model answers is still counted. So rule 7 above stands as written, and the count after a cancel or a timeout is read from `/usage`, never assumed.
- Until the backend fixes it, two invalid model answers in a row give a bare 500 with a plain text body. The Phase 3 error handling must cope with a body that is not JSON. It shows "Something went wrong".

Decided after Phase 2 (2026-12-07):

1. Bottom navigation becomes a floating pill instead of a full width bar.
   - Position: 16 from the left and right edges, bottom at the safe area inset plus 8 (at least 12 from the screen edge). On wide screens, max width 400, centred.
   - Container: height 64, radius 999, padding 6, `surface` fill, 1px `border`, and a new shadow token `shadowNav`: `0 8 24 rgba(17,24,39,0.10)`. Nothing behind it: no blur, no backdrop, content shows underneath.
   - Four tabs, each flex 1 with radius 999: icon 22, label under it in 11.5 / 14, gap 2. Same icons and labels as before.
   - Active tab: a `brandTint` pill filling the tab, `brand` icon and label at 700. Inactive: transparent, `textSecondary` icon and label at 600. The small 56 by 30 pill behind the icon is removed.
   - The active pill slides to the new tab in 250ms ease out. Under reduced motion it jumps.
   - Keep the swipe pager and the selection haptic. Hide the bar while the keyboard is open.
   - No centre action button.
   - Because the bar floats again, every tab screen needs bottom padding of the bar height plus its offset plus 12, so the last content clears it. On Reply home the composer, the language button, "Get replies" and the privacy link all sit above the bar.
   - The elevation rule in 1.3 changes with it: the bottom navigation is a third thing that floats and carries a shadow.
2. Composer (5.2): "Paste a message" adds a quote block instead of dropping the clipboard text into the text area.
   - The block sits inside the composer, above the text area, in the same row pattern as the screenshot thumbnail: `bg` fill, radius 12, padding 10 12, a label in 12.5 / 700 `textSecondary`, the pasted text in 15 below it (three lines, then an ellipsis), and a remove control with a 44 hit area.
   - The label reads "Their message" by default. Tapping the label flips it to "My message" and back. Both strings are proposed.
   - Each paste adds another block, in order. A pasted block counts as input, so "Get replies" is enabled.
   - Sending. With at least one block, `manual_text` is the blocks in order, each line prefixed "Them: " or "Me: ", and whatever the user typed goes into the note through `buildUserNote`. With no blocks, typed text is sent as `manual_text` exactly as before.
   - The "replying to" quote on Your replies uses the last "Their message" block.
   - No backend change.

Decided after Phase 4 (2026-12-07):

1. What Lovli keeps, the Ask Lovli block. This replaces the line and the retention string above, because conversations now live on the phone (decision 8).
   - Line: "Kept on this phone so you can come back to them. Delete any time."
   - Retention: "On this phone until you log out or delete them. Your latest one stays with your account."
2. A forced sign out (a 401 on a live session) clears the same device keys as logout, including the Ask Lovli conversations, and then leaves the signed in screens for the log in screen, as logout does.
3. Launching with no connection never signs the user out.
   - In the session check at launch the token is removed only when the server answers 401. On any other failure (no connection, a timeout, a server error) the token is kept.
   - While it is kept, the splash screen holds: the wordmark, the caution banner "You're offline" / "I'll be ready when you're back.", and a "Try again" link button that runs the check again.
   - The check also runs again by itself when the connection returns.
   - The rule is `sessionCheckFailure` in `src/utils/session-logic.ts`, with a test in `scripts/test-pure-logic.js`.

Decided after Phase 5 (2026-12-07):

1. About list on the person profile (5.8, decision 21). The row title is "How you met" and the value is the typed text. "Met on" is dropped.
2. Older hidden fields. This replaces the rule in 5.8 that those fields are never cleared.
   - When an older card is opened in the edit form, Notes is prefilled with the existing notes plus each older field that has something in it, each on its own line with a plain label: "Likes: ...", "Dislikes: ...", "How they talk: ..." (communication style), "Inside jokes: ...", "Important dates: ...", "What works: ..." (best approach), "Boundaries: ...", "Goal: ...".
   - On save, the result is written to notes and those older fields are cleared.
   - If the user leaves without saving, nothing changes.
3. Launch holding state. This changes item 3 of the list above.
   - "You're offline" / "I'll be ready when you're back." shows only when the phone has no connection.
   - When the phone is online and the check fails, the splash shows the error banner "Something went wrong" / "It's on our side, not yours." (body proposed) with "Try again".
   - The launch session check has its own 10 second timeout.
4. Pronouns. Decision 16 changes: Lovli's own strings use the person's name, never a pronoun.
   - Profile section: "About Aanya".
   - Reply home: "Using what you saved about Aanya".
   - Delete a person, dialog body: "This removes Aanya's notes and timeline. Your past replies stay in history. This can't be undone."
   - Birthday row and moment: "Aanya's birthday".
   - Tool result caption: "Based on this chat only. I can't know what Aanya is thinking.", or "what they're thinking" with nobody selected.
   - `pronounFor` and its uses are removed. Text that comes from the model is still left as written.
   - The "I'm dating" preference no longer drives any copy. Its Settings row is dropped in Phase 7 (decision 17). The stored value is still sent.

Decided after Phase 6 (2026-12-07):

1. Lint. The `lint` script runs ESLint directly, `eslint app src`, so it cannot pass silently. `expo lint` printed nothing and exited 0 even with real errors, so every "lint passes" before this point proved nothing. The three older warnings are fixed where that is safe.
2. First message, status labels on the Writing screen (proposed): "Reading what you told me", "Finding a way in", "Writing your opener".
3. Older fields, the same rule as the other eight (see "Decided after Phase 5", item 2).
   - `current_situation` goes into Notes as "Where things are: ...".
   - `platform` and `city`: if "How did you meet?" is empty, it is prefilled with them joined by ", ". Otherwise they are added to Notes as "Platform: ..." and "City: ...".
   - All three are cleared on save. Nothing changes if the user leaves without saving.
4. Improve my text, result headings (proposed). The card label is "What I changed" instead of "Overall read", and positive points sit under "Why it works better" instead of "Good signs". "Worth watching" stays.

Carried into Phase 7: the "I'm dating" row is dropped from Settings (decision 16 as changed after Phase 5).

Decided after Phase 7 (2026-12-07):

1. Decision 15 is approved. The icon, adaptive icon, splash image and favicon in `mobile/assets/images/` are the Ivory & Cobalt ones, the Android adaptive icon background is `#1746D1`, and the preview folder is deleted. `mobile/scripts/make-brand-assets.swift` stays. The `CLAUDE.md` brand line now reads: "The brand mark is the Lovli wordmark. The app icon and Lovli's avatar use "L." on cobalt."
2. The fallback to `https://api.lovli.in` in `mobile/src/api/client.ts` stays as it is.
3. "Unlimited replies, every day" stays as the Premium wording.

Changed in Phase 8 from the checks at 320, 360, 390 and 430 wide and at large text sizes. Proposed by Claude and accepted by Aman as built (2026-12-07):

1. "Upload screenshot" and "Paste a message" sit side by side from 390 wide, not from 360, and stack below that. At 360 each button is about 141 wide and "Upload screenshot" needs about 157, so both labels were cut. This replaces "side by side from 360 up" in sections 5.2 and 7.
2. Under Lovli's pick, below 375 wide "Copy reply" takes its own row and "Edit" and regenerate sit under it. On one row at 320 the label ran past its button.
3. On the pick up card, "Continue with Aanya" and "Someone new" stack when the first label would not fit its share of the row: a long name, a narrow phone, or large text.
4. With larger system text, rules 1 to 3 use the width divided by the text scale, so the same stacking happens on a wide phone.
5. A button label that is still too long ends in an ellipsis. Before, it ran past both edges of the button.
6. On the person profile, a long "How you met" answer wraps to as many as four lines instead of being cut to one.
7. On Reply home, when the caption beside the person chip has less than about 72 of width, it drops to its own line under the chip.
8. Text size. Headings, section labels and labels inside fixed height controls (buttons, chips, badges, links, single line fields, the composer) follow the system text size up to 1.4 times, just past the largest standard size. Everything a person reads (body copy, replies, chat bubbles, notes, results, list rows) follows it all the way. The values are `textScaleCap` in `mobile/src/theme/typography.ts`.

Added after Phase 8 (2026-12-08): consent before data goes to Anthropic. Approved by Aman.

1. App Store guideline 5.1.2(i) needs explicit permission before personal data goes to a third party AI. One screen, `mobile/app/consent.tsx`, is shown once after sign in: before Quick setup for a new account, and at the next launch for an existing account with no answer stored.
2. Copy, all in `mobile/src/constants/ai-consent.ts`. Title "How Lovli writes your replies". Body "Lovli uses AI from Anthropic. When you ask for help, the chat you share, any screenshots, and your notes about that person are sent to Anthropic to write your reply." Second line "Nothing is sent until you ask." Buttons "Agree and continue" and "Not now". Footer links "Terms" and "Privacy Policy".
3. "Not now" enters the app. The same screen returns the first time the user taps "Get replies", send in Ask Lovli, or a tool's main button, and nothing is sent without an Agree. Agreeing counts only once it is saved: if it cannot be saved the screen says "Couldn't save that" / "Check your connection and try again." and stays. After "Not now" on a request the toast is "Nothing was sent. I can't write for you without this."
4. What Lovli keeps has the switch "Send to Anthropic" / "Needed for replies, Ask Lovli and the tools." and the footnote "To write your replies, what you share is sent to Anthropic, our AI provider."
5. The answer is stored on the account as `ai_consent` with `ai_consent_at` (backend branch `backend-ai-consent`). The server records it and refuses nothing unless `AI_CONSENT_REQUIRED=true`, which stays off for now. That branch also removes the Emergent path, so Anthropic is the only recipient the code can reach.
6. The three item list is final while `MEMORY_ENGINE_ENABLED` is off in production, which Aman confirmed. If it is turned on, the body must also name how the user writes.

## 10. Phases

One branch, `ivory-cobalt`. One commit per phase. Stop after each phase and wait.

**Phase 0. Read and audit. No code.**
Read this document, `CLAUDE.md`, `docs/API_CONTRACT.md`, the theme files, every file in `mobile/app` and `mobile/src/components`. Then report:
1. A file by file plan for phases 1 to 8, including where the reply draft state will live and how `/replies` cancels a request.
2. The retention audit for decision 18. For screenshots, pasted or typed messages, generated replies, Ask Lovli conversations, people notes and style learning events: what is stored, in which collection, for how long, and what deletes it, with file and line references. Facts only.
3. Whether a failed generation can use a daily reply (section 6.3).
4. What the "Hindi + English mixed" option tells the model to produce (decision 14).
5. The client timeout for generation (60 seconds in `src/api/client.ts` today), and whether 10 seconds is the right point for the "Still working on it" banner.
6. Every user facing string in the current app that makes a privacy, retention or capability claim.
7. Anything in this document that conflicts with the code or with itself.
Stop.

**Phase 1. Foundation.**
Tokens with the temporary legacy block, fonts, `Icon`, every component in section 3, `Screen`, the bottom navigation, the toast, `app.json` and the status bar. Add a development only route `app/dev/components.tsx` (reachable only when `__DEV__` is true) that renders every component in every state from sections 3 and 6, so the system can be reviewed on a device before any screen is rebuilt. At the end of this phase the old screens still work and look roughly right through the legacy block.

**Phase 2. Entry.** Splash, Welcome, Sign up or log in with its password, sign up and forgot password steps, Quick setup.

**Phase 3. Reply.** Reply home in all four drawn states, the person sheet, `/replies` with Writing and Your replies, insights, the daily limit sheet, the What Lovli keeps screen (5.12), and the states in 6.1, 6.2 and 6.3. Move the sample flow onto the new layouts. This is the core of the app: test every path in section 7 by hand.

**Phase 4. Ask Lovli.** Home, conversation, past conversations, empty state.

**Phase 5. People.** List, profile, add and edit, "Lovli noticed", delete dialog, empty state.

**Phase 6. More tools.** Grid, the shared input and result layouts, all six tools.

**Phase 7. Account.** Premium, Settings, Notifications, the learned style screen restyled, and the final retention lines on What Lovli keeps once Aman has confirmed them.

**Phase 8. Clean up and check.**
- Delete the legacy token block, `gradients`, `AmbientGlow`, `GlassCard`, `PrivacySheet`, `LovliLogo`, the old reply components that nothing imports, and the dev components route unless Aman wants to keep it. Remove the two old font packages, and `expo-blur` and `expo-linear-gradient` if nothing imports them.
- Search `app/` and `src/` for the banned strings in section 8, for any hex colour or font family outside the theme files, for `Ionicons`, `LinearGradient` and `BlurView`. There should be none.
- Update the header comments in `colors.ts` and `typography.ts` to point at this document and `docs/design/ivory-cobalt/`. Update `CLAUDE.md` only for the brand mark line, and only after decision 15. Add one line at the top of the older design docs in `docs/` saying they are superseded by this one. Do not delete them.
- Check by hand at 320, 360, 390 and 430 wide, at the largest system text size, with reduced motion on, and with VoiceOver on the Reply flow. Write down what you could not check.

**Report after every phase.** Keep it short: files changed; what was skipped and why; every proposed string you used; any new decision that came up, with your default; the exact steps to see the phase on a device; and the output of `yarn typecheck`, `yarn lint`, `yarn lint:copy` and `node scripts/test-pure-logic.js`.

Definition of done for the whole job: every screen in section 5 and every state in section 6 exists and matches; nothing in section 8 remains; no claim in the app is unverified; the four checks pass; and Aman has signed off each phase.
