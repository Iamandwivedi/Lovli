// Which of the two avatar tint pairs a person gets. A stable hash of the
// person's id, so a person keeps the same colour on every screen. Pure, and
// covered by scripts/test-pure-logic.js.

export type AvatarTone = "brand" | "positive";

const TONES: readonly AvatarTone[] = ["brand", "positive"];

export const avatarTone = (seed?: string | null): AvatarTone => {
  if (!seed) return "brand";
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return TONES[hash % TONES.length];
};

/** The letter shown in an avatar: the first letter or digit of the name. */
export const avatarInitial = (name?: string | null): string => {
  const trimmed = (name || "").trim();
  if (!trimmed) return "?";
  return Array.from(trimmed)[0].toUpperCase();
};
