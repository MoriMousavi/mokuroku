"use client";

import {
  COVER_COLORS,
  getCoverColor,
  type CoverColorDef,
} from "@/lib/catalogs/cover-colors";
import { cn } from "@/lib/utils";

export function CoverColorPicker({
  value,
  onChange,
  disabled = false,
  label,
  clearLabel,
  locale = "fa",
  className,
}: {
  value: string;
  onChange: (next: string) => void;
  disabled?: boolean;
  label?: string;
  clearLabel?: string;
  locale?: "fa" | "en";
  className?: string;
}) {
  const selected = getCoverColor(value);

  return (
    <div className={cn("cover-color-picker", className)}>
      {label ? (
        <p className="cover-color-picker__label">{label}</p>
      ) : null}
      <div
        className="cover-color-picker__swatches"
        role="listbox"
        aria-label={label}
      >
        {COVER_COLORS.map((c) => (
          <Swatch
            key={c.id}
            color={c}
            selected={value === c.id}
            disabled={disabled}
            locale={locale}
            onSelect={() => onChange(c.id)}
          />
        ))}
      </div>
      <div className="cover-color-picker__meta">
        <span className="cover-color-picker__name">
          {selected
            ? locale === "fa"
              ? selected.labelFa
              : selected.labelEn
            : "—"}
        </span>
        {clearLabel && value ? (
          <button
            type="button"
            className="cover-color-picker__clear"
            disabled={disabled}
            onClick={() => onChange("")}
          >
            {clearLabel}
          </button>
        ) : null}
      </div>
    </div>
  );
}

function Swatch({
  color,
  selected,
  disabled,
  locale,
  onSelect,
}: {
  color: CoverColorDef;
  selected: boolean;
  disabled: boolean;
  locale: "fa" | "en";
  onSelect: () => void;
}) {
  const name = locale === "fa" ? color.labelFa : color.labelEn;
  return (
    <button
      type="button"
      role="option"
      aria-selected={selected}
      aria-label={name}
      title={name}
      disabled={disabled}
      className={cn(
        "cover-color-picker__swatch",
        selected && "is-selected",
        color.luminance >= 0.7 && "is-light",
      )}
      style={{ backgroundColor: color.hex }}
      onClick={onSelect}
    />
  );
}
