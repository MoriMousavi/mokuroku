"use client";

import { useEffect, useId, useState } from "react";
import {
  formatRatingDisplay,
  normalizeRating,
  parseRatingInput,
  RATING_MAX,
  RATING_MIN,
} from "@/lib/rating";
import { cn } from "@/lib/utils";

const ICON_SRC = "/icons/book-rating.png";

type Fill = "empty" | "half" | "full";

function fillForIcon(index1: number, value: number | null): Fill {
  if (value === null) return "empty";
  if (value >= index1) return "full";
  if (value >= index1 - 0.5) return "half";
  return "empty";
}

/**
 * Icons use row-reverse so fill grows from the right (RTL start).
 * Within each icon, the right half is the first half of that unit.
 */
function scoreFromPointer(index1: number, clientX: number, el: HTMLElement) {
  const rect = el.getBoundingClientRect();
  const fromLeft = clientX - rect.left;
  const ratio = fromLeft / Math.max(rect.width, 1);
  return ratio >= 0.5 ? index1 - 0.5 : index1;
}

export function BookRating({
  value,
  onChange,
  disabled = false,
  clearLabel,
  className,
}: {
  value: number | null;
  onChange: (next: number | null) => void;
  disabled?: boolean;
  clearLabel?: string;
  className?: string;
}) {
  const labelId = useId();
  const [hover, setHover] = useState<number | null>(null);
  const [draft, setDraft] = useState(() =>
    value === null ? "" : formatRatingDisplay(value, "en"),
  );

  useEffect(() => {
    setDraft(value === null ? "" : formatRatingDisplay(value, "en"));
  }, [value]);

  const shown = hover ?? value;

  function commit(next: number | null) {
    const n = normalizeRating(next);
    onChange(n);
    setDraft(n === null ? "" : formatRatingDisplay(n, "en"));
  }

  return (
    <div className={cn("book-rating", className)}>
      <div
        className="book-rating__icons"
        dir="ltr"
        role="slider"
        aria-labelledby={labelId}
        aria-valuemin={RATING_MIN}
        aria-valuemax={RATING_MAX}
        aria-valuenow={value ?? undefined}
        aria-valuetext={
          value === null ? clearLabel ?? "—" : formatRatingDisplay(value, "fa")
        }
        onMouseLeave={() => setHover(null)}
      >
        {Array.from({ length: 10 }, (_, i) => {
          const index1 = i + 1;
          const fill = fillForIcon(index1, shown);
          return (
            <button
              key={index1}
              type="button"
              className={cn(
                "book-rating__btn",
                fill === "full" && "is-full",
                fill === "half" && "is-half",
                fill === "empty" && "is-empty",
              )}
              disabled={disabled}
              aria-label={`${index1}`}
              onMouseMove={(e) => {
                if (disabled) return;
                setHover(scoreFromPointer(index1, e.clientX, e.currentTarget));
              }}
              onClick={(e) => {
                if (disabled) return;
                const next = scoreFromPointer(
                  index1,
                  e.clientX,
                  e.currentTarget,
                );
                commit(value === next ? null : next);
                setHover(null);
              }}
            >
              <span
                className="book-rating__glyph"
                aria-hidden
                style={{
                  WebkitMaskImage: `url(${ICON_SRC})`,
                  maskImage: `url(${ICON_SRC})`,
                }}
              >
                {fill === "half" ? (
                  <span
                    className="book-rating__half"
                    style={{
                      WebkitMaskImage: `url(${ICON_SRC})`,
                      maskImage: `url(${ICON_SRC})`,
                    }}
                  />
                ) : null}
              </span>
            </button>
          );
        })}
      </div>

      <div className="book-rating__value-row">
        <span id={labelId} className="book-rating__value type-tabular">
          {value === null ? "—" : formatRatingDisplay(value, "fa")}
          <span className="book-rating__of">/۱۰</span>
        </span>
        <input
          type="text"
          inputMode="decimal"
          className="book-rating__input ui-input"
          disabled={disabled}
          value={draft}
          placeholder="0–10"
          dir="ltr"
          aria-label="0–10"
          onChange={(e) => setDraft(e.target.value)}
          onBlur={() => {
            if (!draft.trim()) {
              commit(null);
              return;
            }
            const parsed = parseRatingInput(draft);
            if (parsed === null) {
              setDraft(
                value === null ? "" : formatRatingDisplay(value, "en"),
              );
              return;
            }
            commit(parsed);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
          }}
        />
        {clearLabel ? (
          <button
            type="button"
            className="book-rating__clear"
            disabled={disabled || value === null}
            onClick={() => commit(null)}
          >
            {clearLabel}
          </button>
        ) : null}
      </div>
    </div>
  );
}
