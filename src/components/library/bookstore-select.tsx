"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CreatableSearchSelect,
  type CreatableSelectOption,
} from "@/components/ui/creatable-search-select";
import { BUILTIN_BOOKSTORE_NAMES } from "@/lib/catalogs/bookstores";
import type { Messages } from "@/lib/i18n";

type BookstoreRow = {
  BookstoreID: string;
  Name: string;
  IsBuiltin?: boolean;
};

export function BookstoreSelect({
  value,
  onChange,
  messages,
  disabled = false,
  id,
}: {
  value: string;
  onChange: (value: string) => void;
  messages: Messages;
  disabled?: boolean;
  id?: string;
}) {
  const [options, setOptions] = useState<CreatableSelectOption[]>(() =>
    BUILTIN_BOOKSTORE_NAMES.map((name) => ({ value: name, label: name })),
  );

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/bookstores");
      const data = (await res.json()) as { bookstores?: BookstoreRow[] };
      if (!res.ok) return;
      const rows = data.bookstores ?? [];
      const mapped = rows.map((r) => ({
        value: r.Name,
        label: r.Name,
        meta: r.IsBuiltin ? messages.defaultBadge : undefined,
      }));
      // Ensure builtins even if API lags.
      const have = new Set(mapped.map((m) => m.value));
      for (const name of BUILTIN_BOOKSTORE_NAMES) {
        if (!have.has(name)) {
          mapped.unshift({
            value: name,
            label: name,
            meta: messages.defaultBadge,
          });
        }
      }
      setOptions(mapped);
    } catch {
      /* keep builtins */
    }
  }, [messages.defaultBadge]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <CreatableSearchSelect
      id={id}
      value={value}
      options={options}
      disabled={disabled}
      placeholder={messages.bookBookstorePlaceholder}
      searchPlaceholder={messages.bookBookstoreSearch}
      emptyLabel={messages.bookBookstoreEmpty}
      addLabel={(q) => `${messages.bookBookstoreAdd} «${q}»`}
      onChange={(next) => {
        onChange(next);
        if (next && !options.some((o) => o.value === next)) {
          setOptions((prev) => [{ value: next, label: next }, ...prev]);
        }
      }}
    />
  );
}
