"use client";

import { cn } from "@/lib/utils";

export function ChoiceSegment({
  value,
  options,
  onChange,
  disabled = false,
  labelledBy,
  ariaLabel,
}: {
  value: string;
  options: ReadonlyArray<{ value: string; label: string }>;
  onChange: (value: string) => void;
  disabled?: boolean;
  labelledBy?: string;
  ariaLabel?: string;
}) {
  return (
    <div
      className="scheme-segment choice-segment"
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
