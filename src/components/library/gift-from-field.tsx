"use client";

import { useEffect, useMemo, useState } from "react";
import { Label } from "@/components/ui/label";
import { MultiCreatableSelect } from "@/components/ui/multi-creatable-select";
import type { Messages } from "@/lib/i18n";

function splitNames(raw: string): string[] {
  return raw
    .split(/\s*[،,؛;]\s*/)
    .map((name) => name.trim())
    .filter(Boolean);
}

function joinNames(names: string[]): string {
  return names.map((name) => name.trim()).filter(Boolean).join("، ");
}

export function GiftFromField({
  id,
  value,
  disabled,
  messages,
  onChange,
}: {
  id: string;
  value: string;
  disabled?: boolean;
  messages: Messages;
  onChange: (value: string) => void;
}) {
  const [suggestions, setSuggestions] = useState<string[]>([]);
  useEffect(() => {
    void fetch("/api/keywords?field=giftFrom")
      .then((res) => res.json())
      .then((data: { names?: string[] }) => setSuggestions(data.names ?? []))
      .catch(() => undefined);
  }, []);

  const values = useMemo(() => splitNames(value), [value]);
  const options = useMemo(() => {
    const seen = new Set(values.map((name) => name.toLocaleLowerCase("fa")));
    return [
      ...values.map((name) => ({ value: name, label: name })),
      ...suggestions
        .filter((name) => !seen.has(name.toLocaleLowerCase("fa")))
        .map((name) => ({ value: name, label: name })),
    ];
  }, [suggestions, values]);

  return (
    <div className="add-book__field add-book__field--wide">
      <Label htmlFor={id}>{messages.bookGiftFrom}</Label>
      <MultiCreatableSelect
        id={id}
        values={values}
        options={options}
        disabled={disabled}
        max={12}
        placeholder={messages.bookGiftFromPlaceholder}
        onChange={(next) => onChange(joinNames(next))}
      />
    </div>
  );
}
