/**
 * Standard book-cover palette ordered by frequency in real cover design.
 * Persist the `id` on Books.CoverColor.
 */
export type CoverColorDef = {
  id: string;
  hex: string;
  /** Relative luminance 0–1 for ink contrast. */
  luminance: number;
  labelFa: string;
  labelEn: string;
};

export const COVER_COLORS: readonly CoverColorDef[] = [
  {
    id: "white",
    hex: "#F7F5F0",
    luminance: 0.92,
    labelFa: "سفید",
    labelEn: "White",
  },
  {
    id: "black",
    hex: "#1A1816",
    luminance: 0.08,
    labelFa: "مشکی",
    labelEn: "Black",
  },
  {
    id: "cream",
    hex: "#E8DCC8",
    luminance: 0.72,
    labelFa: "کرم",
    labelEn: "Cream",
  },
  {
    id: "red",
    hex: "#B3262A",
    luminance: 0.2,
    labelFa: "قرمز",
    labelEn: "Red",
  },
  {
    id: "navy",
    hex: "#1E2A44",
    luminance: 0.12,
    labelFa: "سرمه‌ای",
    labelEn: "Navy",
  },
  {
    id: "forest",
    hex: "#2F4A3C",
    luminance: 0.16,
    labelFa: "سبز جنگلی",
    labelEn: "Forest",
  },
  {
    id: "burgundy",
    hex: "#6B2430",
    luminance: 0.14,
    labelFa: "زرشکی",
    labelEn: "Burgundy",
  },
  {
    id: "ochre",
    hex: "#C4A04A",
    luminance: 0.48,
    labelFa: "اخرایی",
    labelEn: "Ochre",
  },
  {
    id: "teal",
    hex: "#3A6B6E",
    luminance: 0.28,
    labelFa: "فیروزه‌ای تیره",
    labelEn: "Teal",
  },
  {
    id: "charcoal",
    hex: "#4A4743",
    luminance: 0.18,
    labelFa: "ذغالی",
    labelEn: "Charcoal",
  },
  {
    id: "orange",
    hex: "#C45A1A",
    luminance: 0.32,
    labelFa: "نارنجی",
    labelEn: "Orange",
  },
  {
    id: "purple",
    hex: "#5A3A62",
    luminance: 0.16,
    labelFa: "بنفش",
    labelEn: "Purple",
  },
  {
    id: "lightblue",
    hex: "#7EB6D9",
    luminance: 0.62,
    labelFa: "آبی روشن",
    labelEn: "Light blue",
  },
  {
    id: "yellow",
    hex: "#E6C84A",
    luminance: 0.72,
    labelFa: "زرد",
    labelEn: "Yellow",
  },
  {
    id: "pink",
    hex: "#D46A8C",
    luminance: 0.42,
    labelFa: "صورتی",
    labelEn: "Pink",
  },
  {
    id: "brown",
    hex: "#7A4A2E",
    luminance: 0.2,
    labelFa: "قهوه‌ای",
    labelEn: "Brown",
  },
  {
    id: "olive",
    hex: "#6A6B34",
    luminance: 0.3,
    labelFa: "زیتونی",
    labelEn: "Olive",
  },
  {
    id: "gray",
    hex: "#8B8680",
    luminance: 0.46,
    labelFa: "خاکستری",
    labelEn: "Gray",
  },
  {
    id: "mint",
    hex: "#7FBF9E",
    luminance: 0.62,
    labelFa: "نعنایی",
    labelEn: "Mint",
  },
  {
    id: "coral",
    hex: "#D4654A",
    luminance: 0.38,
    labelFa: "مرجانی",
    labelEn: "Coral",
  },
] as const;

export const COVER_COLOR_IDS = COVER_COLORS.map((c) => c.id);

export function getCoverColor(id: string | null | undefined): CoverColorDef | null {
  if (!id) return null;
  return COVER_COLORS.find((c) => c.id === id) ?? null;
}

/** Empty string means no color. Unknown ids are rejected. */
export function normalizeCoverColor(id: string | null | undefined): string {
  const value = (id ?? "").trim();
  if (!value) return "";
  if (!getCoverColor(value)) {
    throw new Error("invalid_cover_color");
  }
  return value;
}

/** Keep a stored palette id; drop unknown legacy values in the form. */
export function knownCoverColorId(id: string | null | undefined): string {
  return getCoverColor(id)?.id ?? "";
}

/**
 * Pick ink that stays readable on the cover fill.
 * Mid tones (≥ ~0.45) get dark ink; darker fills get light ink.
 */
export function coverInkClass(luminance: number): "ink-dark" | "ink-light" {
  return luminance >= 0.45 ? "ink-dark" : "ink-light";
}

/** Stronger ink tokens for mid-luminance covers (ochre, cream, etc.). */
export function coverInkStyle(luminance: number): {
  ["--shelf-ink"]: string;
  ["--shelf-ink-shadow"]: string;
} {
  if (luminance >= 0.65) {
    return {
      ["--shelf-ink"]: "#14110e",
      ["--shelf-ink-shadow"]: "0 1px 0 rgba(255, 255, 255, 0.35)",
    };
  }
  if (luminance >= 0.45) {
    return {
      ["--shelf-ink"]: "#1a1510",
      ["--shelf-ink-shadow"]:
        "0 0 0.12rem rgba(255, 255, 255, 0.55), 0 1px 0 rgba(255, 255, 255, 0.25)",
    };
  }
  if (luminance >= 0.28) {
    return {
      ["--shelf-ink"]: "#fff8ee",
      ["--shelf-ink-shadow"]:
        "0 0 0.14rem rgba(0, 0, 0, 0.65), 0 1px 2px rgba(0, 0, 0, 0.55)",
    };
  }
  return {
    ["--shelf-ink"]: "#f7f2e8",
    ["--shelf-ink-shadow"]: "0 1px 2px rgba(0, 0, 0, 0.55)",
  };
}

/** Hash fallback when no CoverColor is set (legacy shelves). */
export function hashCoverTone(title: string): {
  className: string;
  luminance: number;
} {
  const tones = [
    { className: "tone-a", luminance: 0.18 },
    { className: "tone-b", luminance: 0.12 },
    { className: "tone-c", luminance: 0.42 },
    { className: "tone-d", luminance: 0.22 },
    { className: "tone-e", luminance: 0.55 },
    { className: "tone-f", luminance: 0.28 },
  ];
  let hash = 0;
  for (let i = 0; i < title.length; i++) {
    hash = (hash * 31 + title.charCodeAt(i)) | 0;
  }
  return tones[Math.abs(hash) % tones.length]!;
}
