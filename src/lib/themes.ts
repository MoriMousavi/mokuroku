export const THEMES = [
  { key: "library", labelFa: "کتابخانه‌ای شیک", swatch: ["#e9e3d8", "#7a2e3a", "#2c4a3e"] },
  { key: "wood", labelFa: "قهوه‌ای چوب", swatch: ["#e8dccb", "#8a4b22", "#6b4423"] },
  { key: "navy", labelFa: "سرمه‌ای", swatch: ["#e4e9f1", "#1f3a68", "#14213d"] },
  { key: "cream", labelFa: "کرم", swatch: ["#f7f3ec", "#7d3b40", "#c6b9a4"] },
  { key: "rainbow", labelFa: "رنگین‌کمانی", swatch: ["#e5484d", "#f5a524", "#3e9b4f"] },
  { key: "green", labelFa: "طیف سبز", swatch: ["#e6eee4", "#2f6b4a", "#3f6b45"] },
  { key: "yellow", labelFa: "طیف زرد", swatch: ["#f5efd9", "#9a6a00", "#a5801d"] },
  { key: "slate", labelFa: "خاکستری آرام", swatch: ["#eaedf0", "#3d5a73", "#55636e"] },
] as const;

export type ThemeKey = (typeof THEMES)[number]["key"];

export const DEFAULT_THEME: ThemeKey = "library";

export function isThemeKey(value: unknown): value is ThemeKey {
  return typeof value === "string" && THEMES.some((t) => t.key === value);
}
