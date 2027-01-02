"use client";

import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { ChevronsUpDown, Search } from "lucide-react";
import { cn } from "@/lib/utils";

export type SearchableSelectOption = {
  value: string;
  label: string;
  meta?: string;
  /** Optional mark shown beside the label, such as a country flag. */
  icon?: ReactNode;
  /** Shown under the title in the list (and on the closed trigger when selected). */
  description?: string;
};

export function SearchableSelect({
  value,
  options,
  onChange,
  placeholder,
  searchPlaceholder,
  emptyLabel,
  disabled = false,
  id,
  className,
  filterOptions,
}: {
  value: string;
  options: SearchableSelectOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyLabel?: string;
  disabled?: boolean;
  id?: string;
  className?: string;
  /** Optional custom filter; default matches label/value/meta. */
  filterOptions?: (
    options: SearchableSelectOption[],
    query: string,
  ) => SearchableSelectOption[];
}) {
  const listId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  const selected = options.find((o) => o.value === value) ?? null;

  const visible = useMemo(() => {
    if (filterOptions) return filterOptions(options, query);
    const q = query.trim().toLowerCase();
    if (!q) return options.slice(0, 60);
    return options
      .filter((o) => {
        const blob =
          `${o.label} ${o.value} ${o.meta ?? ""} ${o.description ?? ""}`.toLowerCase();
        return blob.includes(q);
      })
      .slice(0, 60);
  }, [filterOptions, options, query]);

  useEffect(() => {
    function onDoc(e: MouseEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", onDoc);
    return () => document.removeEventListener("pointerdown", onDoc);
  }, []);

  useEffect(() => {
    if (open) {
      setQuery("");
      window.setTimeout(() => inputRef.current?.focus(), 0);
    }
  }, [open]);

  return (
    <div
      ref={rootRef}
      className={cn("search-select", open && "is-open", className)}
    >
      <button
        id={id}
        type="button"
        className="search-select__trigger scheme-select"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => {
          if (disabled) return;
          setOpen((v) => !v);
        }}
      >
        <span className={cn("search-select__value", !selected && "is-placeholder")}>
          {selected ? (
            <>
              <span className="search-select__value-main">
                {selected.icon ? (
                  <span className="search-select__icon" aria-hidden>
                    {selected.icon}
                  </span>
                ) : null}
                <span className="search-select__value-label">{selected.label}</span>
              </span>
              {selected.description ? (
                <span className="search-select__value-desc">
                  {selected.description}
                </span>
              ) : null}
            </>
          ) : (
            (placeholder ?? "—")
          )}
        </span>
        <ChevronsUpDown size={14} strokeWidth={2} aria-hidden />
      </button>

      {open ? (
        <div className="search-select__pop" role="presentation">
          <div className="search-select__search">
            <Search size={14} strokeWidth={2} aria-hidden />
            <input
              ref={inputRef}
              type="search"
              value={query}
              placeholder={searchPlaceholder ?? placeholder}
              aria-label={searchPlaceholder ?? placeholder}
              autoComplete="off"
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  e.preventDefault();
                  setOpen(false);
                }
                if (e.key === "Enter" && visible[0]) {
                  e.preventDefault();
                  onChange(visible[0].value);
                  setOpen(false);
                }
              }}
            />
          </div>
          <ul className="search-select__list" id={listId} role="listbox">
            {visible.length === 0 ? (
              <li className="search-select__empty">{emptyLabel ?? "—"}</li>
            ) : (
              visible.map((opt) => (
                <li key={opt.value}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={opt.value === value}
                    className={cn(
                      "search-select__option",
                      opt.value === value && "is-selected",
                    )}
                    onClick={() => {
                      onChange(opt.value);
                      setOpen(false);
                    }}
                  >
                    {opt.icon ? (
                      <span className="search-select__icon" aria-hidden>
                        {opt.icon}
                      </span>
                    ) : null}
                    <span className="search-select__option-main">
                      <span className="search-select__option-label">
                        {opt.label}
                      </span>
                      {opt.description ? (
                        <span className="search-select__option-desc">
                          {opt.description}
                        </span>
                      ) : null}
                    </span>
                    {opt.meta ? (
                      <span className="search-select__meta">{opt.meta}</span>
                    ) : null}
                  </button>
                </li>
              ))
            )}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
