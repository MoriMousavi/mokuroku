"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { ChevronsUpDown, Search } from "lucide-react";
import { compactNameKey, normalizeNameKey } from "@/lib/name-key";
import { cn } from "@/lib/utils";

function optionMatchesQuery(
  option: CreatableSelectOption,
  query: string,
): boolean {
  const q = normalizeNameKey(query);
  if (!q) return true;
  const blob = normalizeNameKey(
    `${option.label} ${option.value} ${option.meta ?? ""}`,
  );
  if (q.split(" ").every((token) => blob.includes(token))) return true;
  const compactQ = compactNameKey(q);
  return !!compactQ && compactNameKey(blob).includes(compactQ);
}

export type CreatableSelectOption = {
  value: string;
  label: string;
  meta?: string;
};

/**
 * Searchable select that can also commit a free-text value
 * (e.g. new bookstore name) via Enter or “add” row.
 */
export function CreatableSearchSelect({
  value,
  options,
  onChange,
  placeholder,
  searchPlaceholder,
  emptyLabel,
  addLabel,
  disabled = false,
  id,
  className,
  allowEmpty = true,
}: {
  value: string;
  options: CreatableSelectOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyLabel?: string;
  /** e.g. (q) => `افزودن «${q}»` */
  addLabel?: (query: string) => string;
  disabled?: boolean;
  id?: string;
  className?: string;
  allowEmpty?: boolean;
}) {
  const listId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  const selected = options.find((o) => o.value === value) ?? null;
  const display = selected?.label ?? (value || "");

  const visible = useMemo(() => {
    const q = normalizeNameKey(query);
    if (!q) return options.slice(0, 80);
    return options.filter((o) => optionMatchesQuery(o, query)).slice(0, 80);
  }, [options, query]);

  const canAdd = useMemo(() => {
    const q = query.trim();
    if (!q) return false;
    const key = normalizeNameKey(q);
    return !options.some(
      (o) =>
        o.value === q ||
        normalizeNameKey(o.label) === key ||
        normalizeNameKey(o.value) === key,
    );
  }, [options, query]);

  useEffect(() => {
    function onDoc(e: MouseEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", onDoc);
    return () => document.removeEventListener("pointerdown", onDoc);
  }, []);

  useEffect(() => {
    if (open) {
      setQuery(value || "");
      window.setTimeout(() => inputRef.current?.focus(), 0);
    }
  }, [open, value]);

  function commit(next: string) {
    const key = normalizeNameKey(next);
    const existing = key
      ? options.find(
          (o) =>
            normalizeNameKey(o.value) === key ||
            normalizeNameKey(o.label) === key,
        )
      : undefined;
    onChange(existing ? existing.value : next);
    setOpen(false);
  }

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
        <span className={cn(!display && "is-placeholder")}>
          {display || placeholder || "—"}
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
                if (e.key === "Enter") {
                  e.preventDefault();
                  const q = query.trim();
                  if (
                    visible[0] &&
                    (!q ||
                      normalizeNameKey(visible[0].label).includes(
                        normalizeNameKey(q),
                      ))
                  ) {
                    commit(visible[0].value);
                    return;
                  }
                  if (q) commit(q);
                }
              }}
            />
          </div>
          <ul className="search-select__list" id={listId} role="listbox">
            {allowEmpty ? (
              <li>
                <button
                  type="button"
                  role="option"
                  aria-selected={!value}
                  className={cn(
                    "search-select__option",
                    !value && "is-selected",
                  )}
                  onClick={() => commit("")}
                >
                  <span>—</span>
                </button>
              </li>
            ) : null}
            {visible.map((opt) => (
              <li key={opt.value}>
                <button
                  type="button"
                  role="option"
                  aria-selected={opt.value === value}
                  className={cn(
                    "search-select__option",
                    opt.value === value && "is-selected",
                  )}
                  onClick={() => commit(opt.value)}
                >
                  <span>{opt.label}</span>
                  {opt.meta ? (
                    <span className="search-select__meta">{opt.meta}</span>
                  ) : null}
                </button>
              </li>
            ))}
            {canAdd ? (
              <li>
                <button
                  type="button"
                  role="option"
                  aria-selected={false}
                  className="search-select__option is-create"
                  onClick={() => commit(query.trim())}
                >
                  <span>
                    {addLabel
                      ? addLabel(query.trim())
                      : query.trim()}
                  </span>
                </button>
              </li>
            ) : null}
            {visible.length === 0 && !canAdd ? (
              <li className="search-select__empty">{emptyLabel ?? "—"}</li>
            ) : null}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
