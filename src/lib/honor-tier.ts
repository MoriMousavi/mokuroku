export const HONOR_TIERS = ["gold", "silver", "bronze"] as const;

export type HonorTier = (typeof HONOR_TIERS)[number] | "";

export function normalizeHonorTier(value: unknown): HonorTier {
  const tier = typeof value === "string" ? value.trim() : "";
  if (tier === "gold" || tier === "silver" || tier === "bronze") return tier;
  return "";
}

/** Rank weight used whenever a badge is compared as a number. */
export const HONOR_WEIGHT = {
  gold: 50,
  silver: 30,
  bronze: 20,
} as const;

export function honorWeight(value: unknown): number {
  const tier = normalizeHonorTier(value);
  if (!tier) return 0;
  return HONOR_WEIGHT[tier];
}

/**
 * Badge first (gold 50, silver 30, bronze 20, none 0), then the 0–10 score.
 * A badge always ranks above a record that has only a numeric score.
 */
export function compareHonorThenRating(
  a: { tier: unknown; rating: number | null | undefined },
  b: { tier: unknown; rating: number | null | undefined },
): number {
  const byBadge = honorWeight(b.tier) - honorWeight(a.tier);
  if (byBadge !== 0) return byBadge;
  return (b.rating ?? -1) - (a.rating ?? -1);
}
