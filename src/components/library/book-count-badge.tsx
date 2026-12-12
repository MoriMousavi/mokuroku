import type { MouseEvent } from "react";
import { toPersianDigits } from "@/lib/persian-digits";
import { cn } from "@/lib/utils";

function BadgeMark({ count }: { count: number }) {
  const digits = toPersianDigits(count);
  return (
    <>
      <svg
        className="book-count-mark__svg"
        viewBox="0 0 64 64"
        aria-hidden
        focusable="false"
      >
        <rect
          className="book-count-mark__plate"
          x="4"
          y="4"
          width="56"
          height="56"
          rx="14"
        />
        <rect className="book-count-mark__book" x="16" y="22" width="9" height="26" rx="1.5" />
        <rect className="book-count-mark__book" x="27" y="20" width="9" height="28" rx="1.5" />
        <g transform="rotate(14 42 34)">
          <rect className="book-count-mark__book" x="37.5" y="18" width="9" height="28" rx="1.5" />
          <rect className="book-count-mark__stripe" x="39.2" y="22" width="5.6" height="1.6" rx="0.6" />
          <rect className="book-count-mark__stripe" x="39.2" y="25.2" width="5.6" height="1.6" rx="0.6" />
        </g>
        <rect className="book-count-mark__stripe" x="17.7" y="26" width="5.6" height="1.6" rx="0.6" />
        <rect className="book-count-mark__stripe" x="17.7" y="29.2" width="5.6" height="1.6" rx="0.6" />
        <rect className="book-count-mark__stripe" x="28.7" y="24" width="5.6" height="1.6" rx="0.6" />
        <rect className="book-count-mark__stripe" x="28.7" y="27.2" width="5.6" height="1.6" rx="0.6" />
        <rect className="book-count-mark__shelf" x="14" y="48" width="36" height="3.5" rx="1.75" />
      </svg>
      <span className="book-count-mark__pill" lang="fa">
        {digits}
      </span>
    </>
  );
}

/** Three books on a shelf + ochre count pill (matches product icon). */
export function BookCountBadge({
  count,
  className,
  label,
  onClick,
}: {
  count: number;
  className?: string;
  label?: string;
  /** When set, badge opens the entity's book list. */
  onClick?: () => void;
}) {
  const digits = toPersianDigits(count);
  const aria = label ? `${digits} ${label}` : digits;

  if (onClick) {
    return (
      <button
        type="button"
        className={cn("book-count-mark is-clickable", className)}
        title={aria}
        aria-label={aria}
        onClick={(e: MouseEvent) => {
          e.preventDefault();
          e.stopPropagation();
          onClick();
        }}
      >
        <BadgeMark count={count} />
      </button>
    );
  }

  return (
    <span
      className={cn("book-count-mark", className)}
      title={aria}
      aria-label={aria}
      role="img"
    >
      <BadgeMark count={count} />
    </span>
  );
}
