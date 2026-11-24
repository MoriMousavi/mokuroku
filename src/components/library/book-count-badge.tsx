import { BookMarked } from "lucide-react";
import { toPersianDigits } from "@/lib/persian-digits";
import { cn } from "@/lib/utils";

export function BookCountBadge({
  count,
  className,
}: {
  count: number;
  className?: string;
}) {
  return (
    <span
      className={cn("book-count-badge", className)}
      title={toPersianDigits(count)}
      aria-label={toPersianDigits(count)}
    >
      <BookMarked
        size={14}
        strokeWidth={2}
        aria-hidden
        className="book-count-badge__icon"
      />
      <span className="book-count-badge__num" lang="fa">
        {toPersianDigits(count)}
      </span>
    </span>
  );
}
