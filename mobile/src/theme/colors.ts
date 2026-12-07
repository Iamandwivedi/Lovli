// Lovli design tokens: Ivory & Cobalt.
// Spec: docs/CLAUDE_CODE_PROMPT_IVORY_COBALT_2026-12-06.md, section 1.
// Light ivory background, white cards with hairline borders, one cobalt accent.
// No gradient, blur or glow anywhere in the new design.

const tokens = {
  // -- Surfaces --
  bg: "#F7F5EF", // app background (ivory)
  surface: "#FFFFFF", // cards, inputs, sheets, navigation

  // -- Brand --
  brand: "#1746D1", // primary actions, selected, links, brand mark (cobalt)
  brandPressed: "#1235A6",
  brandTint: "#E5EBFF", // selected option, active tab, Lovli's pick
  onBrand: "#FFFFFF", // label on a brand or negative fill

  // -- Text --
  text: "#111827",
  textSecondary: "#555B66", // supporting text, placeholders, inactive tabs

  // -- Lines --
  border: "#DDDCD6", // decorative borders and dividers only (1.3:1 on ivory)
  inputEdge: "#85837C", // boundary of inputs and unselected controls (3:1)

  // -- Disabled --
  disabledFill: "#ECEAE4",
  disabledText: "#8B8E96",

  // -- Semantic --
  positive: "#176B5B",
  positiveBg: "#DDECE4",
  negative: "#B8394B",
  negativeBg: "#F8DEE1",
  negativeOnBg: "#A32D3F", // error text and icon on negativeBg (negative is 4.44:1 there)
  caution: "#8A5000",
  cautionBg: "#FFF0D5",

  // -- From the artboards --
  scrim: "rgba(17,24,39,0.38)", // behind sheets and dialogs
  toastBg: "#111827",
  skeleton: "#DDDCD6", // skeleton bars on white
  skeletonOnTint: "#C9D5FB", // skeleton bars on brandTint
  skeletonOnTintStrong: "#B9C7F5", // first skeleton bar on brandTint
  thumbBusyOverlay: "rgba(247,245,239,0.82)",
  thumbFailedOverlay: "rgba(248,222,225,0.9)",
  shadow: "#111827", // shadow colour for the two floating things below
} as const;

// =============================================================================
// TEMPORARY LEGACY BLOCK. Phase 8 deletes everything between these two rules.
// Each old V3 dark glass name still imported by a screen that has not been
// rebuilt yet maps to the nearest new value, so those screens keep compiling
// and look roughly right. Never use these names in new code.
// =============================================================================
const legacy = {
  surfaceRaised: tokens.surface,
  surfaceSoft: tokens.surface,
  glassFill: tokens.surface,
  glassFillLow: tokens.surface,
  glassStroke: tokens.border,
  glassStrokeStrong: tokens.border,
  hairline: tokens.border,
  divider: tokens.border,
  card: tokens.surface,
  cardGlass: tokens.surface,
  borderStrong: tokens.brand,

  ctaBg: tokens.brand,
  ctaBorder: tokens.brand,
  ctaText: tokens.onBrand,
  ctaShadow: "transparent",
  shadowCard: "transparent",

  gradientStart: tokens.brand,
  gradientEnd: tokens.brand,
  violet: tokens.brand,
  lavender: tokens.brand,
  lavenderSoft: tokens.brand,
  lavenderText: tokens.brand,
  violetTint: tokens.brandTint,
  violetTintBorder: tokens.skeletonOnTint,

  textPrimary: tokens.text,
  textSoft: tokens.text,
  textMuted: tokens.textSecondary,
  textFaint: tokens.textSecondary,
  textDim: tokens.disabledText,
  textDisabled: tokens.disabledText,

  greenFlag: tokens.positive,
  green: tokens.positive,
  amber: tokens.caution,
  pink: tokens.negative,
  sky: tokens.brand,
  redFlag: tokens.negative,
  roseTint: tokens.negativeBg,
  danger: tokens.negative,
} as const;

/** TEMPORARY (legacy). Old spacing names. New code uses `spacing`. */
export const space = {
  xs: 4,
  s: 8,
  m: 12,
  l: 16,
  xl: 24,
  xxl: 32,
  xxxl: 48,
} as const;

/** TEMPORARY (legacy). Old radius names. New code uses `radius`. */
export const radii = {
  sm: 10,
  md: 14,
  input: 16,
  lg: 18,
  card: 20,
  xl: 22,
  pill: 999,
} as const;

/** TEMPORARY (legacy). Old font size names. New code uses `textStyles`. */
export const fontSize = {
  xs: 11,
  sm: 12,
  base: 14,
  md: 15,
  lg: 17,
  xl: 20,
  xxl: 24,
  xxxl: 30,
} as const;

/** TEMPORARY (legacy). The new design has no gradient: both stops are ivory. */
export const gradients = {
  primary: [tokens.brand, tokens.brand] as const,
  primaryAngled: { start: { x: 0, y: 0 }, end: { x: 1, y: 1 } },
  screen: [tokens.bg, tokens.bg] as const,
  hero: [tokens.bg, tokens.bg] as const,
  progress: [tokens.brand, tokens.brand] as const,
  glow: ["transparent", "transparent"] as const,
} as const;
// =============================================================================
// END OF TEMPORARY LEGACY BLOCK (the `...legacy` spread below goes with it).
// =============================================================================

export const colors = { ...legacy, ...tokens } as const;

/** Spacing steps: 4, 8, 12, 16, 20, 24, 32, 40. */
export const spacing = {
  s4: 4,
  s8: 8,
  s12: 12,
  s16: 16,
  s20: 20,
  s24: 24,
  s32: 32,
  s40: 40,
} as const;

/** Screen side padding. Brand screens are Welcome, Auth, Onboarding, Premium. */
export const layout = {
  screenPadding: 20,
  screenPaddingNarrow: 16, // at 320 wide
  brandPadding: 24,
  narrowWidth: 340,
  maxContentWidth: 480, // tablet and desktop: one centred column
} as const;

export const radius = {
  small: 12, // thumbnail, icon tile, segment
  inner: 14, // inner button, banner
  input: 16, // input, option row, toast
  card: 18,
  large: 20, // composer, large card, Lovli's pick
  dialog: 24,
  button: 26, // buttons and sheet top corners
  pill: 999, // chip and pill
} as const;

// Elevation: borders first. Only things that float get a shadow: the toast,
// the dialog and the bottom navigation. Sheets use the scrim. Cards never
// have a shadow.
export const shadows = {
  // design: 0 8 24 rgba(17,24,39,0.10)
  nav: {
    shadowColor: tokens.shadow,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 6,
  },
  // design: 0 8 24 rgba(17,24,39,0.18)
  float: {
    shadowColor: tokens.shadow,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.18,
    shadowRadius: 12,
    elevation: 8,
  },
  // design: 0 12 32 rgba(17,24,39,0.12)
  dialog: {
    shadowColor: tokens.shadow,
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.12,
    shadowRadius: 16,
    elevation: 12,
  },
} as const;

/** Motion durations in ms (spec 1.4). */
export const motion = {
  press: 120, // button press, chip select: colour change only
  fade: 200, // toast, insight expand, thumbnail appear: fade and 8px slide
  sheet: 300, // sheets and screen push, ease out
  dots: 1200, // loading dots loop
  pulse: 1400, // skeleton pulse loop
} as const;
