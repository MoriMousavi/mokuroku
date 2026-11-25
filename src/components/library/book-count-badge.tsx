import { toPersianDigits } from "@/lib/persian-digits";
import { cn } from "@/lib/utils";

/** Compact book-shaped mark with the count in the center — no «N کتاب» text. */
export function BookCountBadge({
  count,
  className,
  label,
}: {
  count: number;
  className?: string;
  /** Accessible name, e.g. messages.libraryBookCount */
  label?: string;
}) {
  const digits = toPersianDigits(count);
  const aria = label ? `${digits} ${label}` : digits;
  return (
    <span
      className={cn("book-count-mark", className)}
      title={aria}
      aria-label={aria}
      role="img"
    >
      <svg
        className="book-count-mark__svg"
        viewBox="0 0 40 48"
        aria-hidden
        focusable="false"
      >
        <path
          className="book-count-mark__cover"
          d="M6 4.5h22c2.5 0 4.5 2 4.5 4.5v30c0 2.5-2 4.5-4.5 4.5H6c-1.4 0-2.5-1.1-2.5-2.5V7c0-1.4 1.1-2.5 2.5-2.5z"
        />
        <path
          className="book-count-mark__spine"
          d="M6 4.5c1.4 0 2.5 1.1 2.5 2.5v31.5c0 1.4-1.1 2.5-2.5 2.5"
        />
        <path
          className="book-count-mark__edge"
          d="M28.5 7.5h2.2c1.2 0 2.2 1 2.2 2.2v25.6c0 1.2-1 2.2-2.2 2.2h-2.2"
        />
      </svg>
      <span className="book-count-mark__num" lang="fa">
        {digits}
      </span>
    </span>
  );
}
