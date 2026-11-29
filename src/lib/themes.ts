export const THEMES = [
  { key: "library", labelFa: "قفسهٔ چوبی", swatch: ["#5c3a21", "#8b5a2b", "#d2a679"] },
  { key: "wood", labelFa: "گردوی تیره", swatch: ["#2a1810", "#6b3f24", "#a67c52"] },
  { key: "navy", labelFa: "سرمه‌ای", swatch: ["#0b1224", "#1a2f55", "#3d5a8a"] },
  { key: "cream", labelFa: "کرم", swatch: ["#f7f3ec", "#7d3b40", "#c6b9a4"] },
  { key: "rainbow", labelFa: "رنگین‌کمانی", swatch: ["#e5484d", "#f5a524", "#3e9b4f"] },
  { key: "green", labelFa: "طیف سبز", swatch: ["#1a2a1c", "#3d8f5c", "#243a28"] },
  { key: "yellow", labelFa: "طیف زرد", swatch: ["#faf6ea", "#c4a04a", "#f0e6c4"] },
  { key: "slate", labelFa: "طوسی آرام", swatch: ["#e8e8e8", "#6e6e6e", "#dcdcdc"] },
] as const;

export type ThemeKey = (typeof THEMES)[number]["key"];

export const DEFAULT_THEME: ThemeKey = "library";

export function isThemeKey(value: unknown): value is ThemeKey {
  return typeof value === "string" && THEMES.some((t) => t.key === value);
}
