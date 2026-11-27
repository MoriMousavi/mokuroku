"use client";

import { X } from "lucide-react";
import {
  CreatableSearchSelect,
  type CreatableSelectOption,
} from "@/components/ui/creatable-search-select";
import { cn } from "@/lib/utils";

/** Chips plus a searchable dropdown that can also add a brand-new value. */
export function MultiCreatableSelect({
  values,
  onChange,
  options,
  placeholder = "انتخاب یا افزودن…",
  disabled = false,
  id,
  max = 40,
  className,
}: {
  values: string[];
  onChange: (next: string[]) => void;
  options: CreatableSelectOption[];
  placeholder?: string;
  disabled?: boolean;
  id?: string;
  max?: number;
  className?: string;
}) {
  const remaining = options.filter((o) => !values.includes(o.value));
  const labelOf = (v: string) => options.find((o) => o.value === v)?.label ?? v;

  return (
    <div className={cn("multi-select", className)} dir="rtl">
      {values.length > 0 ? (
        <ul className="multi-select__chips">
          {values.map((v) => (
            <li key={v} className="multi-select__chip">
              <span>{labelOf(v)}</span>
              <button
                type="button"
                aria-label={`حذف ${labelOf(v)}`}
                disabled={disabled}
                onClick={() => onChange(values.filter((x) => x !== v))}
              >
                <X size={13} strokeWidth={2.5} />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <CreatableSearchSelect
        id={id}
        value=""
        options={remaining}
        allowEmpty={false}
        disabled={disabled || values.length >= max}
        placeholder={placeholder}
        searchPlaceholder="جستجو یا نوشتن مورد جدید…"
        emptyLabel="موردی نیست؛ بنویسید تا اضافه شود."
        addLabel={(q) => `افزودن «${q}»`}
        onChange={(next) => {
          const v = next.trim();
          if (v && !values.includes(v)) onChange([...values, v].slice(0, max));
        }}
      />
    </div>
  );
}
