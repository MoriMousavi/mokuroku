export const HONOR_TIERS = ["gold", "silver", "bronze"] as const;

export type HonorTier = (typeof HONOR_TIERS)[number] | "";

export function normalizeHonorTier(value: unknown): HonorTier {
  const tier = typeof value === "string" ? value.trim() : "";
  if (tier === "gold" || tier === "silver" || tier === "bronze") return tier;
  return "";
}
