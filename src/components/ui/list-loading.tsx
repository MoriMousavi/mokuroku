import { brand } from "@/lib/brand";
import { cn } from "@/lib/utils";

export function ListLoading({
  label,
  page = false,
  compact = false,
}: {
  label: string;
  page?: boolean;
  compact?: boolean;
}) {
  return (
    <div
      className={cn(
        "list-loading",
        page && "list-loading--page",
        compact && "list-loading--compact",
      )}
      role="status"
      aria-live="polite"
      dir="rtl"
      aria-label={label}
    >
      <span className="list-loading__mark" aria-hidden>
        <span className="list-loading__ring" />
        {/* Decorative mark; the status label is announced separately. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={brand.APP_LOGO}
          alt=""
          width={compact ? 36 : 52}
          height={compact ? 36 : 52}
          className="list-loading__logo"
        />
      </span>
    </div>
  );
}
