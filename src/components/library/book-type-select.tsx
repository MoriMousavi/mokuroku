"use client";

import { useEffect, useMemo, useState } from "react";
import {
  SearchableSelect,
  type SearchableSelectOption,
} from "@/components/ui/searchable-select";
import type { BookTypeRow } from "@/lib/book-types";

export function BookTypeSelect({
  value,
  fallbackCode,
  onChange,
  id,
  disabled = false,
  placeholder,
  searchPlaceholder,
  emptyLabel,
}: {
  value: string;
  /** When BookTypeID is empty, match an active type by BookTypeCode / legacy WorkKind. */
  fallbackCode?: string;
  onChange: (
    bookTypeID: string,
    meta?: { title: string; description: string },
  ) => void;
  id?: string;
  disabled?: boolean;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyLabel?: string;
}) {
  const [types, setTypes] = useState<BookTypeRow[]>([]);

  useEffect(() => {
    let cancelled = false;
    void fetch("/api/book-types")
      .then((r) => r.json())
      .then((d: { types?: BookTypeRow[] }) => {
        if (!cancelled) setTypes(d.types ?? []);
      })
      .catch(() => {
        if (!cancelled) setTypes([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const resolvedValue = useMemo(() => {
    if (value) return value;
    const code = (fallbackCode ?? "").trim();
    if (!code) return "";
    return types.find((t) => t.BookTypeCode === code)?.BookTypeID ?? "";
  }, [value, fallbackCode, types]);

  const options: SearchableSelectOption[] = useMemo(
    () =>
      types.map((t) => ({
        value: t.BookTypeID,
        label: t.BookTypeTitle,
        description: t.BookTypeDescription,
      })),
    [types],
  );

  return (
    <SearchableSelect
      id={id}
      value={resolvedValue}
      options={options}
      disabled={disabled}
      onChange={(next) => {
        const row = types.find((t) => t.BookTypeID === next);
        onChange(
          next,
          row
            ? {
                title: row.BookTypeTitle,
                description: row.BookTypeDescription,
              }
            : undefined,
        );
      }}
      placeholder={placeholder ?? "انتخاب نوع اثر"}
      searchPlaceholder={searchPlaceholder ?? "جستجو در نوع اثر…"}
      emptyLabel={emptyLabel ?? "موردی یافت نشد"}
      filterOptions={(opts, query) => {
        const q = query.trim().toLowerCase();
        if (!q) return opts;
        return opts.filter((o) => {
          const blob = `${o.label} ${o.description ?? ""}`.toLowerCase();
          return blob.includes(q);
        });
      }}
    />
  );
}
