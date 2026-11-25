"use client";

import { Check, ChevronDown, ChevronUp } from "lucide-react";
import { cn } from "@/lib/utils";

export function CollapsibleSection({
  id,
  title,
  open,
  onToggle,
  children,
  className,
  complete = false,
  meta,
}: {
  id?: string;
  title: string;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
  className?: string;
  /** Subtle completion indicator when section has real values. */
  complete?: boolean;
  /** Optional short meta on the right (e.g. "اختیاری"). */
  meta?: string;
}) {
  return (
    <section
      id={id}
      className={cn(
        "form-section",
        open && "is-open",
        complete && "is-complete",
        className,
      )}
    >
      <button
        type="button"
        className="form-section__toggle"
        aria-expanded={open}
        onClick={onToggle}
      >
        <span className="form-section__title-row">
          {complete ? (
            <span className="form-section__check" aria-hidden>
              <Check size={14} strokeWidth={2.5} />
            </span>
          ) : (
            <span className="form-section__dot" aria-hidden />
          )}
          <span>{title}</span>
          {meta ? <span className="form-section__meta">{meta}</span> : null}
        </span>
        {open ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
      </button>
      {open ? <div className="form-section__body">{children}</div> : null}
    </section>
  );
}
