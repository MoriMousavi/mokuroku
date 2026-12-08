"use client";

import { useEffect, useState } from "react";
import {
  CreatableSearchSelect,
  type CreatableSelectOption,
} from "@/components/ui/creatable-search-select";
import { MultiCreatableSelect } from "@/components/ui/multi-creatable-select";

type Source = "people" | "publishers";

type PersonRow = {
  Name?: string;
  NameFa?: string;
  NameEn?: string;
  NameOriginal?: string;
};

type PublisherRow = {
  Name?: string;
  NameEn?: string;
};

const cache = new Map<Source, Promise<CreatableSelectOption[]>>();

function personOptions(rows: PersonRow[]): CreatableSelectOption[] {
  const byValue = new Map<string, CreatableSelectOption>();
  for (const row of rows) {
    const primary =
      row.NameFa?.trim() ||
      row.Name?.trim() ||
      row.NameEn?.trim() ||
      row.NameOriginal?.trim() ||
      "";
    if (!primary) continue;
    // Alternate scripts go in meta so client search matches Name / NameEn / …
    const metaParts = Array.from(
      new Set(
        [row.NameFa, row.Name, row.NameEn, row.NameOriginal]
          .map((part) => part?.trim() ?? "")
          .filter((part) => part && part !== primary),
      ),
    );
    const meta = metaParts.join(" · ") || undefined;
    const prev = byValue.get(primary);
    if (!prev) {
      byValue.set(primary, { value: primary, label: primary, meta });
    } else if (meta && !prev.meta) {
      prev.meta = meta;
    }
  }
  return Array.from(byValue.values()).sort((a, b) =>
    a.label.localeCompare(b.label, "fa"),
  );
}

function publisherOptions(rows: PublisherRow[]): CreatableSelectOption[] {
  const byValue = new Map<string, CreatableSelectOption>();
  for (const row of rows) {
    const primary = row.Name?.trim() || row.NameEn?.trim() || "";
    if (!primary) continue;
    const meta =
      row.NameEn?.trim() && row.NameEn.trim() !== primary
        ? row.NameEn.trim()
        : undefined;
    if (!byValue.has(primary)) {
      byValue.set(primary, { value: primary, label: primary, meta });
    }
  }
  return Array.from(byValue.values()).sort((a, b) =>
    a.label.localeCompare(b.label, "fa"),
  );
}

function loadOptions(source: Source): Promise<CreatableSelectOption[]> {
  let pending = cache.get(source);
  if (!pending) {
    // People API pages by default (20, random). Ask for the full directory so
    // every defined author is findable in book-form pickers.
    const url =
      source === "people"
        ? "/api/people?pageSize=0&sort=name"
        : "/api/publishers";
    pending = fetch(url)
      .then((r) => r.json())
      .then(
        (d: {
          people?: PersonRow[];
          publishers?: PublisherRow[];
        }) => {
          if (source === "people") return personOptions(d.people ?? []);
          return publisherOptions(d.publishers ?? []);
        },
      )
      .catch(() => {
        cache.delete(source);
        return [];
      });
    cache.set(source, pending);
  }
  return pending;
}

export function splitNames(value: string): string[] {
  return value
    .split(/\s*[،,؛;]\s*/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Typeahead over existing people/publishers; new names can be typed in. */
export function NamePicker({
  source,
  value,
  onChange,
  multiple = false,
  disabled,
  id,
  placeholder,
}: {
  source: Source;
  value: string;
  onChange: (value: string) => void;
  multiple?: boolean;
  disabled?: boolean;
  id?: string;
  placeholder?: string;
}) {
  const [options, setOptions] = useState<CreatableSelectOption[]>([]);

  useEffect(() => {
    let alive = true;
    void loadOptions(source).then((o) => {
      if (alive) setOptions(o);
    });
    return () => {
      alive = false;
    };
  }, [source]);

  if (multiple) {
    return (
      <MultiCreatableSelect
        id={id}
        values={splitNames(value)}
        options={options}
        disabled={disabled}
        placeholder={placeholder ?? "جستجو در اشخاص یا افزودن…"}
        max={8}
        onChange={(names) => onChange(names.join("، "))}
      />
    );
  }

  return (
    <CreatableSearchSelect
      id={id}
      value={value}
      options={options}
      disabled={disabled}
      placeholder={placeholder ?? "جستجو یا افزودن…"}
      searchPlaceholder="نام را بنویسید…"
      emptyLabel="موردی نیست؛ بنویسید تا اضافه شود."
      addLabel={(q) => `افزودن «${q}»`}
      onChange={onChange}
    />
  );
}
