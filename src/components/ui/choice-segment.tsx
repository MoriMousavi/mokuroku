"use client";

import { cn } from "@/lib/utils";

export function ChoiceSegment({
  value,
  options,
  onChange,
  disabled = false,
  labelledBy,
  ariaLabel,
  appearance = "segment",
}: {
  value: string;
  options: ReadonlyArray<{ value: string; label: string }>;
  onChange: (value: string) => void;
  disabled?: boolean;
  labelledBy?: string;
  ariaLabel?: string;
  /** `choices` draws each option as its own control. Default keeps the shared bar. */
  appearance?: "segment" | "choices";
}) {
  const choices = appearance === "choices";
  return (
    <div
      className={cn(
        "scheme-segment choice-segment",
        choices && "choice-group",
      )}
      role="radiogroup"
      aria-labelledby={labelledBy}
      aria-label={ariaLabel}
    >
      {options.map((option) => {
        const active = value === option.value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={active}
            disabled={disabled}
            className={cn("scheme-segment__item", active && "is-active")}
            onClick={() => onChange(option.value)}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
