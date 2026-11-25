"use client";

import { cn } from "@/lib/utils";
import type { CatalogOption } from "@/lib/catalogs/book-catalogs";

/** Toggle chips for a fixed catalog (genres). */
export function MultiChipSelect({
  options,
  values,
  onChange,
  disabled = false,
  locale = "fa",
  className,
}: {
  options: readonly CatalogOption[];
  values: string[];
  onChange: (next: string[]) => void;
  disabled?: boolean;
  locale?: "fa" | "en";
  className?: string;
}) {
  function toggle(value: string) {
    if (values.includes(value)) {
      onChange(values.filter((v) => v !== value));
    } else {
      onChange([...values, value].slice(0, 20));
    }
  }

  return (
    <div className={cn("chip-select", className)} role="group">
      {options.map((opt) => {
        const active = values.includes(opt.value);
        return (
          <button
            key={opt.value}
            type="button"
            className={cn("chip-select__item", active && "is-active")}
            disabled={disabled}
            aria-pressed={active}
            onClick={() => toggle(opt.value)}
          >
            {locale === "en" ? opt.labelEn : opt.labelFa}
          </button>
        );
      })}
    </div>
  );
}
