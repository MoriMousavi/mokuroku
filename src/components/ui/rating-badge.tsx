import { formatRatingDisplay, normalizeRating } from "@/lib/rating";
import { cn } from "@/lib/utils";

/**
 * Compact score mark for list/summary rows (matches BookCountBadge layout).
 * In RTL the number pill sits on the inline-end side → left of the icon.
 */
export function RatingBadge({
  value,
  className,
  label,
  locale = "fa",
}: {
  value: number | null | undefined;
  className?: string;
  label?: string;
  locale?: "fa" | "en";
}) {
  const n = normalizeRating(value ?? null);
  if (n === null) return null;
  const digits = formatRatingDisplay(n, locale);
  const aria = label ? `${label} ${digits}` : digits;
  return (
    <span
      className={cn("rating-mark", className)}
      title={aria}
      aria-label={aria}
      role="img"
    >
      <svg
        className="rating-mark__svg"
        viewBox="0 0 64 64"
        aria-hidden
        focusable="false"
      >
        <rect
          className="rating-mark__plate"
          x="4"
          y="4"
          width="56"
          height="56"
          rx="14"
        />
        {/* Star */}
        <path
          className="rating-mark__star"
          d="M32 14.5l5.2 10.5 11.6 1.7-8.4 8.2 2 11.5L32 41.2l-10.4 5.5 2-11.5-8.4-8.2 11.6-1.7L32 14.5z"
        />
      </svg>
      <span className="rating-mark__pill" lang={locale === "fa" ? "fa" : "en"}>
        {digits}
      </span>
    </span>
  );
}
