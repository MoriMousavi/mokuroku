"use client";

import { useEffect, useState } from "react";
import {
  CreatableSearchSelect,
  type CreatableSelectOption,
} from "@/components/ui/creatable-search-select";
import { MultiCreatableSelect } from "@/components/ui/multi-creatable-select";
import type { PersonKind } from "@/lib/db/schema";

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

const cache = new Map<string, Promise<CreatableSelectOption[]>>();

function cacheKey(source: Source, personKind?: PersonKind): string {
  return personKind ? `${source}:${personKind}` : source;
}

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

function loadOptions(
  source: Source,
  personKind?: PersonKind,
): Promise<CreatableSelectOption[]> {
  const key = cacheKey(source, personKind);
  let pending = cache.get(key);
  if (!pending) {
    // People API pages by default (20, random). Ask for the full directory so
    // every defined person is findable in book-form pickers.
    // Author picker: all people. Translator: prefer translator kind, then merge
    // the full directory so authors who also translate remain searchable.
    const urls =
      source === "people"
        ? personKind === "translator"
          ? [
              `/api/people?pageSize=0&sort=name&kind=translator`,
              "/api/people?pageSize=0&sort=name",
            ]
          : personKind
            ? [
                `/api/people?pageSize=0&sort=name&kind=${encodeURIComponent(personKind)}`,
              ]
            : ["/api/people?pageSize=0&sort=name"]
        : ["/api/publishers"];
    pending = Promise.all(
      urls.map((url) =>
        fetch(url)
          .then((r) => r.json())
          .catch(() => ({})),
      ),
    )
      .then((payloads) => {
        if (source === "people") {
          const people = payloads.flatMap(
            (d: { people?: PersonRow[] }) => d.people ?? [],
          );
          return personOptions(people);
        }
        const publishers = payloads.flatMap(
          (d: { publishers?: PublisherRow[] }) => d.publishers ?? [],
        );
        return publisherOptions(publishers);
      })
      .catch(() => {
        cache.delete(key);
        return [];
      });
    cache.set(key, pending);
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
  personKind,
}: {
  source: Source;
  value: string;
  onChange: (value: string) => void;
  multiple?: boolean;
  disabled?: boolean;
  id?: string;
  placeholder?: string;
  /** When source is people: filter by role checkbox (e.g. translator). Omit for all people. */
  personKind?: PersonKind;
}) {
  const [options, setOptions] = useState<CreatableSelectOption[]>([]);

  useEffect(() => {
    let alive = true;
    void loadOptions(source, personKind).then((o) => {
      if (alive) setOptions(o);
    });
    return () => {
      alive = false;
    };
  }, [source, personKind]);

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
