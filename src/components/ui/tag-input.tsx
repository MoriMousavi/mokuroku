"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

/** Free-form multi-value tags (topics, keywords). User can add new values. */
export function TagInput({
  values,
  onChange,
  placeholder = "افزودن…",
  disabled = false,
  suggestions = [],
  className,
}: {
  values: string[];
  onChange: (next: string[]) => void;
  placeholder?: string;
  disabled?: boolean;
  suggestions?: string[];
  className?: string;
}) {
  const [draft, setDraft] = useState("");

  function add(raw: string) {
    const value = raw.trim();
    if (!value) return;
    if (values.some((v) => v === value)) {
      setDraft("");
      return;
    }
    onChange([...values, value].slice(0, 40));
    setDraft("");
  }

  function remove(value: string) {
    onChange(values.filter((v) => v !== value));
  }

  const unusedSuggestions = suggestions.filter(
    (s) => !values.some((v) => v === s),
  );

  return (
    <div className={cn("tag-input", className)}>
      <div className="tag-input__chips">
        {values.map((value) => (
          <span key={value} className="tag-input__chip">
            {value}
            <button
              type="button"
              className="tag-input__remove"
              disabled={disabled}
              aria-label={`حذف ${value}`}
              onClick={() => remove(value)}
            >
              <X size={12} />
            </button>
          </span>
        ))}
      </div>
      <input
        type="text"
        className="scheme-select tag-input__field"
        value={draft}
        disabled={disabled}
        placeholder={placeholder}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === ",") {
            e.preventDefault();
            add(draft.replace(/,/g, ""));
          }
        }}
        onBlur={() => {
          if (draft.trim()) add(draft);
        }}
      />
      {unusedSuggestions.length > 0 ? (
        <div className="tag-input__suggestions">
          {unusedSuggestions.slice(0, 12).map((s) => (
            <button
              key={s}
              type="button"
              className="tag-input__suggest"
              disabled={disabled}
              onClick={() => add(s)}
            >
              {s}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
