"use client";

import { useEffect, useState } from "react";
import { Palette } from "lucide-react";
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
  variant?: "select" | "grid";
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

  if (variant === "grid") {
    return (
      <div className={cn("theme-grid", className)} role="radiogroup" aria-label={label}>
        {THEMES.map((t) => (
          <button
            key={t.key}
            type="button"
            role="radio"
            aria-checked={theme === t.key}
            className={cn("theme-grid__item", theme === t.key && "is-active")}
            onClick={() => void choose(t.key)}
          >
            <span className="theme-grid__swatch" aria-hidden>
              {t.swatch.map((c) => (
                <span key={c} style={{ background: c }} />
              ))}
            </span>
            <span>{t.labelFa}</span>
          </button>
        ))}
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
