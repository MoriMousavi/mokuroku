"use client";

import { useEffect, useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { JalaliDatePicker } from "@/components/ui/jalali-date-picker";
import {
  CreatableSearchSelect,
  type CreatableSelectOption,
} from "@/components/ui/creatable-search-select";
import { MultiCreatableSelect } from "@/components/ui/multi-creatable-select";
import {
  GENRES,
  PHYSICAL_CONDITIONS,
  PRIMARY_CATEGORIES,
  TRIM_SIZES,
} from "@/lib/catalogs/book-catalogs";
import {
  formatMoneyAmount,
  formatTomanWords,
  parseMoneyAmount,
  rialsToToman,
} from "@/lib/money";

export function useStorageOptions(): {
  storageOptions: CreatableSelectOption[];
  defaultStorage: string;
} {
  const [locations, setLocations] = useState<string[]>([]);
  const [defaultStorage, setDefaultStorage] = useState("");
  useEffect(() => {
    void fetch("/api/keywords?field=storage")
      .then((r) => r.json())
      .then((d: { locations?: string[]; defaultName?: string }) => {
        setLocations(d.locations ?? []);
        setDefaultStorage(d.defaultName ?? "");
      })
      .catch(() => {});
  }, []);
  const storageOptions = useMemo(
    () => locations.map((l) => ({ value: l, label: l })),
    [locations],
  );
  return { storageOptions, defaultStorage };
}

export function todayIso(): string {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
}

export function tomanToRial(text: string): number | null {
  const n = parseMoneyAmount(text);
  return n === null ? null : n * 10;
}

export function rialToTomanText(rials: number | null | undefined): string {
  if (rials === null || rials === undefined || rials <= 0) return "";
  return formatMoneyAmount(rialsToToman(rials), "fa");
}

export function durationParts(minutes: number | null | undefined): {
  hours: string;
  mins: string;
} {
  if (!minutes || minutes <= 0) return { hours: "", mins: "" };
  return {
    hours: String(Math.floor(minutes / 60)),
    mins: String(minutes % 60),
  };
}

export function durationFromParts(hours: string, mins: string): number | null {
  const total =
    (parseMoneyAmount(hours) ?? 0) * 60 + (parseMoneyAmount(mins) ?? 0);
  return total > 0 ? total : null;
}

export function TomanWords({ text }: { text: string }) {
  const words = formatTomanWords(parseMoneyAmount(text));
  return words ? (
    <p className="add-book__money-hint" dir="rtl">
      {words}
    </p>
  ) : null;
}

/** Price typed in tomans, echoed back in words. */
export function TomanField({
  id,
  label,
  value,
  onChange,
  disabled,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}) {
  return (
    <div className="add-book__field">
      <Label htmlFor={id}>{label}</Label>
      <div className="add-book__money-row">
        <Input
          id={id}
          value={value}
          inputMode="numeric"
          dir="ltr"
          disabled={disabled}
          onChange={(e) => onChange(e.target.value)}
          onBlur={() => {
            const n = parseMoneyAmount(value);
            if (n !== null) onChange(formatMoneyAmount(n, "fa"));
          }}
        />
        <span className="add-book__money-unit" aria-hidden>
          تومان
        </span>
      </div>
      {!disabled ? <TomanWords text={value} /> : null}
    </div>
  );
}

export function DurationField({
  idPrefix,
  hours,
  mins,
  onChange,
}: {
  idPrefix: string;
  hours: string;
  mins: string;
  onChange: (next: { hours: string; mins: string }) => void;
}) {
  return (
    <div className="add-book__field">
      <Label htmlFor={`${idPrefix}-h`}>مدت زمان اثر</Label>
      <div className="add-book__duration">
        <Input
          id={`${idPrefix}-h`}
          value={hours}
          inputMode="numeric"
          maxLength={4}
          aria-label="ساعت"
          onChange={(e) => onChange({ hours: e.target.value, mins })}
        />
        <span>ساعت</span>
        <Input
          id={`${idPrefix}-m`}
          value={mins}
          inputMode="numeric"
          maxLength={2}
          aria-label="دقیقه"
          onChange={(e) => onChange({ hours, mins: e.target.value })}
        />
        <span>دقیقه</span>
      </div>
    </div>
  );
}

export function TrimSizeField({
  id,
  label,
  value,
  onChange,
  disabled,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}) {
  return (
    <div className="add-book__field">
      <Label htmlFor={id}>{label}</Label>
      <CreatableSearchSelect
        id={id}
        value={value}
        options={TRIM_SIZES.filter((o) => o.value !== "other").map((o) => ({
          value: o.value,
          label: o.labelFa,
        }))}
        disabled={disabled}
        placeholder="انتخاب قطع…"
        searchPlaceholder="جستجو یا نوشتن قطع دیگر…"
        emptyLabel="موردی نیست"
        addLabel={(q) => `قطع «${q}»`}
        onChange={onChange}
      />
    </div>
  );
}

export function ConditionField({
  id,
  label,
  value,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const known = PHYSICAL_CONDITIONS.some((o) => o.value === value);
  return (
    <div className="add-book__field">
      <Label htmlFor={id}>{label}</Label>
      <select
        id={id}
        className="scheme-select"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        {!known && value ? <option value={value}>{value}</option> : null}
        {PHYSICAL_CONDITIONS.map((o) => (
          <option key={o.value} value={o.value}>
            {o.labelFa}
          </option>
        ))}
      </select>
    </div>
  );
}

export type AcquiredMode = "" | "today" | "past";

export function acquiredModeOf(iso: string): AcquiredMode {
  if (!iso) return "";
  return iso === todayIso() ? "today" : "past";
}

/** «خرید قدیمی» lets the user pick a date; «خرید روز جاری» fills today. */
export function AcquiredDateField({
  label,
  mode,
  value,
  isGift,
  onChange,
  disabled,
  placeholder,
  clearLabel,
}: {
  label: string;
  mode: AcquiredMode;
  value: string;
  isGift: boolean;
  onChange: (next: { mode: AcquiredMode; date: string }) => void;
  disabled?: boolean;
  placeholder: string;
  clearLabel: string;
}) {
  const options: Array<[Exclude<AcquiredMode, "">, string]> = [
    ["past", isGift ? "قدیمی" : "خرید قدیمی"],
    ["today", isGift ? "امروز" : "خرید روز جاری"],
  ];
  return (
    <div className="add-book__field">
      <Label>{label}</Label>
      <div className="scheme-segment add-book__acq-mode" role="radiogroup">
        {options.map(([m, text]) => (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={mode === m}
            className={
              mode === m
                ? "scheme-segment__item is-active"
                : "scheme-segment__item"
            }
            disabled={disabled}
            onClick={() =>
              onChange({ mode: m, date: m === "today" ? todayIso() : value })
            }
          >
            {text}
          </button>
        ))}
      </div>
      {mode ? (
        <JalaliDatePicker
          value={value}
          onChange={(date) => onChange({ mode, date })}
          disabled={disabled || mode === "today"}
          placeholder={placeholder}
          clearLabel={clearLabel}
        />
      ) : null}
    </div>
  );
}

export function MultiVolumeFields({
  enabled,
  volume,
  total,
  onChange,
  volumeLabel,
  totalLabel,
  disabled,
  idPrefix,
}: {
  enabled: boolean;
  volume: string;
  total: string;
  onChange: (next: { enabled: boolean; volume: string; total: string }) => void;
  volumeLabel: string;
  totalLabel: string;
  disabled?: boolean;
  idPrefix: string;
}) {
  return (
    <>
      <div className="add-book__field add-book__field--check">
        <label className="add-book__check">
          <input
            type="checkbox"
            checked={enabled}
            disabled={disabled}
            onChange={(e) => {
              const on = e.target.checked;
              onChange({
                enabled: on,
                volume: on ? volume || "1" : "",
                total: on ? total || "1" : "",
              });
            }}
          />
          <span>چندجلدی</span>
        </label>
      </div>
      {enabled ? (
        <>
          <div className="add-book__field">
            <Label htmlFor={`${idPrefix}-vol`}>{volumeLabel}</Label>
            <Input
              id={`${idPrefix}-vol`}
              value={volume}
              maxLength={40}
              inputMode="numeric"
              onChange={(e) => onChange({ enabled, volume: e.target.value, total })}
            />
          </div>
          <div className="add-book__field">
            <Label htmlFor={`${idPrefix}-vols`}>{totalLabel}</Label>
            <Input
              id={`${idPrefix}-vols`}
              value={total}
              maxLength={40}
              inputMode="numeric"
              onChange={(e) => onChange({ enabled, volume, total: e.target.value })}
            />
          </div>
        </>
      ) : null}
    </>
  );
}

/** Existing categories, sub-categories and keywords of the owner's books. */
export function useTagOptions(): {
  categoryOptions: CreatableSelectOption[];
  topicOptions: CreatableSelectOption[];
  keywordOptions: CreatableSelectOption[];
  genreOptions: CreatableSelectOption[];
} {
  const [keywords, setKeywords] = useState<string[]>([]);
  const [topics, setTopics] = useState<string[]>([]);
  const [genres, setGenres] = useState<string[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  useEffect(() => {
    const tags = (field: string, set: (v: string[]) => void) =>
      fetch(`/api/keywords?field=${field}`)
        .then((r) => r.json())
        .then((d: { keywords?: Array<{ Keyword: string }> }) =>
          set((d.keywords ?? []).map((k) => k.Keyword)),
        )
        .catch(() => {});
    void tags("keywords", setKeywords);
    void tags("topics", setTopics);
    void tags("genres", setGenres);
    void fetch("/api/keywords?field=categories")
      .then((r) => r.json())
      .then((d: { categories?: string[] }) => setCategories(d.categories ?? []))
      .catch(() => {});
  }, []);
  const categoryOptions = useMemo(() => {
    const builtin = PRIMARY_CATEGORIES.map((o) => ({
      value: o.value as string,
      label: o.labelFa as string,
    }));
    const known = new Set(builtin.map((o) => o.value));
    return [
      ...builtin,
      ...categories.filter((c) => !known.has(c)).map((c) => ({ value: c, label: c })),
    ];
  }, [categories]);
  const topicOptions = useMemo(
    () => topics.map((t) => ({ value: t, label: t })),
    [topics],
  );
  const keywordOptions = useMemo(
    () => keywords.map((t) => ({ value: t, label: t })),
    [keywords],
  );
  const genreOptions = useMemo(() => {
    const builtin = GENRES.map((o) => ({
      value: o.value as string,
      label: o.labelFa as string,
    }));
    const known = new Set(builtin.map((o) => o.value));
    return [
      ...builtin,
      ...genres.filter((g) => !known.has(g)).map((g) => ({ value: g, label: g })),
    ];
  }, [genres]);
  return { categoryOptions, topicOptions, keywordOptions, genreOptions };
}

/** Genres: built-in ones, ones used on earlier books, or a brand-new typed one. */
export function GenreSelect({
  id,
  values,
  options,
  disabled,
  onChange,
}: {
  id?: string;
  values: string[];
  options: CreatableSelectOption[];
  disabled?: boolean;
  onChange: (next: string[]) => void;
}) {
  return (
    <MultiCreatableSelect
      id={id}
      values={values}
      options={options}
      disabled={disabled}
      placeholder="انتخاب ژانر یا افزودن ژانر تازه…"
      onChange={(next) => {
        const byLabel = new Map(options.map((o) => [o.label, o.value]));
        onChange([...new Set(next.map((v) => byLabel.get(v) ?? v))]);
      }}
    />
  );
}