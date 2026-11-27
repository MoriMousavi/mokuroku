"use client";

import { useEffect, useState } from "react";
import { Check, Palette } from "lucide-react";
import { DEFAULT_THEME, THEMES, isThemeKey, type ThemeKey } from "@/lib/themes";
import { cn } from "@/lib/utils";

function currentTheme(): ThemeKey {
  if (typeof document === "undefined") return DEFAULT_THEME;
  const t = document.documentElement.dataset.theme;
  return isThemeKey(t) ? t : DEFAULT_THEME;
}

export function ThemePicker({
  label,
  className,
  variant = "select",
}: {
  label: string;
  className?: string;
  variant?: "select" | "grid" | "swatches";
}) {
  const [theme, setTheme] = useState<ThemeKey>(DEFAULT_THEME);

  useEffect(() => setTheme(currentTheme()), []);

  async function choose(next: ThemeKey) {
    const previous = theme;
    setTheme(next);
    document.documentElement.dataset.theme = next;
    try {
      const res = await fetch("/api/me/theme", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ theme: next }),
      });
      if (!res.ok) throw new Error("failed");
    } catch {
      setTheme(previous);
      document.documentElement.dataset.theme = previous;
    }
  }

  if (variant === "swatches" || variant === "grid") {
    return (
      <div
        className={cn("theme-swatches", variant === "grid" && "theme-swatches--large", className)}
        role="radiogroup"
        aria-label={label}
      >
        {THEMES.map((t) => {
          const active = theme === t.key;
          const [a, b, c] = t.swatch;
          return (
            <button
              key={t.key}
              type="button"
              role="radio"
              aria-checked={active}
              title={t.labelFa}
              className={cn("theme-swatch", active && "is-active")}
              onClick={() => void choose(t.key)}
            >
              <span
                className="theme-swatch__dot"
                style={{
                  background: `conic-gradient(from 200deg, ${a} 0 50%, ${b ?? a} 50% 78%, ${c ?? b ?? a} 78% 100%)`,
                }}
                aria-hidden
              >
                {active ? <Check size={16} strokeWidth={3} /> : null}
              </span>
              <span className="theme-swatch__label">{t.labelFa}</span>
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <label className={cn("theme-picker", className)}>
      <Palette size={15} strokeWidth={1.85} aria-hidden />
      <span className="theme-picker__label">{label}</span>
      <select
        className="theme-picker__select"
        value={theme}
        aria-label={label}
        onChange={(e) => {
          if (isThemeKey(e.target.value)) void choose(e.target.value);
        }}
      >
        {THEMES.map((t) => (
          <option key={t.key} value={t.key}>
            {t.labelFa}
          </option>
        ))}
      </select>
    </label>
  );
}
