"use client";

import { useEffect, useState } from "react";
import {
  CreatableSearchSelect,
  type CreatableSelectOption,
} from "@/components/ui/creatable-search-select";
import { MultiCreatableSelect } from "@/components/ui/multi-creatable-select";

type Source = "people" | "publishers";

const cache = new Map<Source, Promise<CreatableSelectOption[]>>();

function loadOptions(source: Source): Promise<CreatableSelectOption[]> {
  let pending = cache.get(source);
  if (!pending) {
    pending = fetch(`/api/${source}`)
      .then((r) => r.json())
      .then((d: { people?: Array<{ Name: string }>; publishers?: Array<{ Name: string }> }) => {
        const rows = (source === "people" ? d.people : d.publishers) ?? [];
        const names = Array.from(new Set(rows.map((r) => r.Name?.trim()).filter(Boolean)));
        return names
          .sort((a, b) => a.localeCompare(b, "fa"))
          .map((name) => ({ value: name, label: name }));
      })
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
