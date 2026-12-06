// Typography tokens: Ivory & Cobalt.
// Spec: docs/CLAUDE_CODE_PROMPT_IVORY_COBALT_2026-12-06.md, section 1.2.
//
// Fraunces Semibold is for brand moments only: the wordmark, the Welcome,
// onboarding and Premium headlines, the privacy screen headline and the "L."
// monogram. Plus Jakarta Sans is everything else. Noto Sans Devanagari covers
// Devanagari text, which Plus Jakarta Sans does not have.
//
// This file is the only place a fontFamily string may appear. Screens use the
// tokens. app/_layout.tsx loads each family under exactly these names.

import type { TextStyle } from "react-native";

export const fonts = {
  // The 72pt display cut from the official Fraunces 1.000 release, bundled in
  // assets/fonts. The file in the expo-google-fonts package is the text cut,
  // which looks heavier than the design at headline sizes.
  brand: "Fraunces72pt-SemiBold",

  regular: "PlusJakartaSans_400Regular",
  medium: "PlusJakartaSans_500Medium",
  semibold: "PlusJakartaSans_600SemiBold",
  bold: "PlusJakartaSans_700Bold",

  devanagariRegular: "NotoSansDevanagari_400Regular",
  devanagariSemibold: "NotoSansDevanagari_600SemiBold",

  // ===========================================================================
  // TEMPORARY LEGACY NAMES. Phase 8 deletes these with the block further down.
  // ===========================================================================
  displayBold: "PlusJakartaSans_700Bold",
  displaySemibold: "PlusJakartaSans_700Bold",
  displayMedium: "PlusJakartaSans_600SemiBold",
  bodyRegular: "PlusJakartaSans_400Regular",
  bodyMedium: "PlusJakartaSans_500Medium",
  bodySemibold: "PlusJakartaSans_600SemiBold",
  bodyBold: "PlusJakartaSans_700Bold",
  // The rupee sign is in Plus Jakarta Sans at every weight (checked in the
  // font files), so this is only kept until Price.tsx is rebuilt.
  currency: "PlusJakartaSans_600SemiBold",
} as const;

export type FontWeightName = "regular" | "medium" | "semibold" | "bold";

const DEVANAGARI = /[ऀ-ॿ]/;

/** True when the string has any Devanagari character (U+0900 to U+097F). */
export const hasDevanagari = (text?: string | null): boolean =>
  !!text && DEVANAGARI.test(text);

/**
 * The family to render `text` in at `weight`. Devanagari text gets Noto Sans
 * Devanagari at the matching weight (400 for regular and medium, 600 for
 * semibold and bold). Use it for chat bubbles, reply text and the composer,
 * where pasted chats can be in Hindi.
 */
export const fontFor = (
  text: string | null | undefined,
  weight: FontWeightName = "regular",
): string => {
  if (hasDevanagari(text)) {
    return weight === "regular" || weight === "medium"
      ? fonts.devanagariRegular
      : fonts.devanagariSemibold;
  }
  return fonts[weight];
};

// The official 72pt cut draws h, m and n with the "wonk" forms by default.
// The design uses the plain forms, which this cut exposes as stylistic set 1.
const brandFace: TextStyle = {
  fontFamily: fonts.brand,
  fontVariant: ["stylistic-one"],
};

/** Fraunces at any size, for the wordmark and the "L." monogram. */
export const brandText = (size: number, spacingEm = -0.01): TextStyle => ({
  ...brandFace,
  fontSize: size,
  lineHeight: Math.round(size * 1.12),
  letterSpacing: size * spacingEm,
});

// Letter spacing in the design is in em. Here it is em times the font size.
export const textStyles = {
  // -- Brand moments (Fraunces) --
  displayWelcome: { ...brandFace, fontSize: 42, lineHeight: 46, letterSpacing: -0.63 },
  display: { ...brandFace, fontSize: 40, lineHeight: 44, letterSpacing: -0.6 },
  displaySmall: { ...brandFace, fontSize: 34, lineHeight: 38, letterSpacing: -0.34 },
  displayXs: { ...brandFace, fontSize: 28, lineHeight: 32, letterSpacing: 0 },

  // -- Headings (Plus Jakarta Sans 700) --
  h1: { fontFamily: fonts.bold, fontSize: 30, lineHeight: 36, letterSpacing: -0.3 },
  h2Name: { fontFamily: fonts.bold, fontSize: 28, lineHeight: 34 },
  h2Result: { fontFamily: fonts.bold, fontSize: 24, lineHeight: 30 },
  h2: { fontFamily: fonts.bold, fontSize: 22, lineHeight: 28 },
  dialogTitle: { fontFamily: fonts.bold, fontSize: 19, lineHeight: 25 },
  titleBar: { fontFamily: fonts.bold, fontSize: 18, lineHeight: 24 },
  cardTitleLarge: { fontFamily: fonts.bold, fontSize: 18, lineHeight: 23 },
  cardTitle: { fontFamily: fonts.bold, fontSize: 16, lineHeight: 21 },

  // -- Replies --
  replyPick: { fontFamily: fonts.semibold, fontSize: 19, lineHeight: 27.5 },

  // -- Body --
  body: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 24 },
  bodySmall: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 22.5 },
  rowTitle: { fontFamily: fonts.medium, fontSize: 15.5, lineHeight: 21 },
  secondary: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20 },
  secondarySmall: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18.5 },

  // -- Labels --
  sectionLabel: { fontFamily: fonts.bold, fontSize: 14, lineHeight: 20 },
  fieldLabel: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 20 },
  button: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 22 },
  buttonSmall: { fontFamily: fonts.semibold, fontSize: 15, lineHeight: 20 },
  buttonCompact: { fontFamily: fonts.semibold, fontSize: 14.5, lineHeight: 20 },
  link: { fontFamily: fonts.bold, fontSize: 14, lineHeight: 20 },
  chip: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 20 },
  chipSelected: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 20 },
  smallLabel: { fontFamily: fonts.bold, fontSize: 13, lineHeight: 18 },
  badge: { fontFamily: fonts.bold, fontSize: 12.5, lineHeight: 16 },
  tabLabel: { fontFamily: fonts.semibold, fontSize: 11.5, lineHeight: 14 },
  tabLabelActive: { fontFamily: fonts.bold, fontSize: 11.5, lineHeight: 14 },
} as const satisfies Record<string, TextStyle>;

// =============================================================================
// TEMPORARY LEGACY BLOCK. Phase 8 deletes everything from here to the end
// marker, along with the legacy names in `fonts` above. These are the old V3
// presets, remapped to the new families, for screens not rebuilt yet.
// =============================================================================
export const display = {
  hero: { fontFamily: fonts.displayBold, fontSize: 34, lineHeight: 39, letterSpacing: 0 },
  h1: { fontFamily: fonts.displayBold, fontSize: 30, lineHeight: 36, letterSpacing: 0 },
  h2: { fontFamily: fonts.displaySemibold, fontSize: 22, lineHeight: 28, letterSpacing: 0 },
  h3: { fontFamily: fonts.displaySemibold, fontSize: 18, lineHeight: 24, letterSpacing: 0 },
} as const satisfies Record<string, TextStyle>;

export const body = {
  large: { fontFamily: fonts.bodyRegular, fontSize: 16, lineHeight: 24 },
  base: { fontFamily: fonts.bodyRegular, fontSize: 15, lineHeight: 22 },
  small: { fontFamily: fonts.bodyRegular, fontSize: 13, lineHeight: 18 },
  bodyMedium: { fontFamily: fonts.bodyMedium, fontSize: 15, lineHeight: 22 },
  bodySemibold: { fontFamily: fonts.bodySemibold, fontSize: 15, lineHeight: 22 },
  // Old screens spread this name although the old file never defined it.
  bodyBold: { fontFamily: fonts.bodyBold, fontSize: 15, lineHeight: 22 },
  label: { fontFamily: fonts.bodyMedium, fontSize: 13, lineHeight: 16, letterSpacing: 0.1 },
  caption: { fontFamily: fonts.bodyRegular, fontSize: 12, lineHeight: 16, letterSpacing: 0.1 },
} as const satisfies Record<string, TextStyle>;
// =============================================================================
// END OF TEMPORARY LEGACY BLOCK (`display` and `body` leave `typography` too).
// =============================================================================

export const typography = { display, body, fonts, textStyles, fontFor, brandText };
