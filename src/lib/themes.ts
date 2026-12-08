export const THEMES = [
  { key: "library", labelFa: "قفسهٔ چوبی", swatch: ["#4a301c", "#7a4a28", "#d0894a"] },
  { key: "wood", labelFa: "گردوی تیره", swatch: ["#2a1810", "#6b3f24", "#a67c52"] },
  { key: "navy", labelFa: "سرمه‌ای", swatch: ["#0b1224", "#1a2f55", "#3d5a8a"] },
  { key: "cream", labelFa: "کرم", swatch: ["#e4d5b8", "#7d3b40", "#f0e2c6"] },
  { key: "rainbow", labelFa: "رنگین‌کمانی", swatch: ["#e5484d", "#3e63dd", "#3e9b4f"] },
  { key: "green", labelFa: "طیف سبز", swatch: ["#1a2a1c", "#3d8f5c", "#243a28"] },
  { key: "yellow", labelFa: "طیف زرد", swatch: ["#ffe566", "#d4a000", "#ffd12a"] },
  { key: "slate", labelFa: "طوسی آرام", swatch: ["#9e9e9e", "#3f3f3f", "#bcbcbc"] },
] as const;

export type ThemeKey = (typeof THEMES)[number]["key"];

export const DEFAULT_THEME: ThemeKey = "library";

export function isThemeKey(value: unknown): value is ThemeKey {
  return typeof value === "string" && THEMES.some((t) => t.key === value);
}
