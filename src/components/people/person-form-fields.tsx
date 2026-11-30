"use client";

import { useMemo } from "react";
import { BookRating } from "@/components/ui/book-rating";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MultiChipSelect } from "@/components/ui/multi-chip-select";
import {
  SearchableSelect,
  type SearchableSelectOption,
} from "@/components/ui/searchable-select";
import {
  COUNTRIES,
  DEFAULT_NATIONALITY,
  searchCountries,
} from "@/lib/catalogs/countries";
import { PERSON_ROLE_OPTIONS } from "@/lib/catalogs/person-roles";
import {
  birthYearsCompatible,
  gregorianYearToJalaliYear,
  isValidGregorianYear,
  isValidJalaliYear,
  jalaliYearToGregorianYear,
} from "@/lib/dates/jalali";
import type { Messages } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export type PersonFormValues = {
  name: string;
  nameEn: string;
  nationality: string;
  birthYearGregorian: string;
  birthYearJalali: string;
  residence: string;
  roles: string[];
  notes: string;
  userRating: number | null;
};

export function emptyPersonFormValues(): PersonFormValues {
  return {
    name: "",
    nameEn: "",
    nationality: DEFAULT_NATIONALITY,
    birthYearGregorian: "",
    birthYearJalali: "",
    residence: "",
    roles: ["author"],
    notes: "",
    userRating: null,
  };
}

export function parseYearInput(raw: string): number | null {
  const t = raw.trim();
  if (!t) return null;
  if (!/^\d{4}$/.test(t)) return NaN;
  return Number(t);
}

export function validatePersonForm(values: PersonFormValues): string | null {
  if (!values.name.trim()) return "name_required";
  const gy = parseYearInput(values.birthYearGregorian);
  const jy = parseYearInput(values.birthYearJalali);
  if (Number.isNaN(gy) || Number.isNaN(jy)) return "invalid_birth_year";
  if (gy != null && !isValidGregorianYear(gy)) return "invalid_birth_year";
  if (jy != null && !isValidJalaliYear(jy)) return "invalid_birth_year";
  if (!birthYearsCompatible(gy, jy)) return "birth_years_mismatch";
  return null;
}

/** Suggest Latin name only when the full name is already Latin script. */
export function suggestLatinFromName(name: string): string {
  const t = name.trim();
  if (!t) return "";
  // Has Arabic/Persian letters → no automatic transliteration.
  if (/[\u0600-\u06FF]/.test(t)) return "";
  if (/[A-Za-z]/.test(t)) return t;
  return "";
}

export function PersonFormFields({
  values,
  onChange,
  messages,
  disabled = false,
  coreDisabled = false,
  className,
  photoSlot,
}: {
  values: PersonFormValues;
  onChange: (next: Partial<PersonFormValues>) => void;
  messages: Messages;
  disabled?: boolean;
  /** Lock shared identity fields; personal rating and notes stay editable. */
  coreDisabled?: boolean;
  className?: string;
  photoSlot?: React.ReactNode;
}) {
  const lockCore = disabled || coreDisabled;
  const countryOptions: SearchableSelectOption[] = useMemo(
    () =>
      COUNTRIES.map((c) => ({
        value: c.code,
        label: c.labelFa,
        meta: c.code,
      })),
    [],
  );

  function setGregorian(raw: string) {
    const digits = raw.replace(/\D/g, "").slice(0, 4);
    const patch: Partial<PersonFormValues> = {
      birthYearGregorian: digits,
    };
    if (/^\d{4}$/.test(digits)) {
      const gy = Number(digits);
      if (isValidGregorianYear(gy)) {
        const jy = gregorianYearToJalaliYear(gy);
        if (jy != null) patch.birthYearJalali = String(jy);
      }
    } else if (!digits) {
      // keep jalali as-is when clearing? clear both for consistency when user clears gregorian that was synced
    }
    onChange(patch);
  }

  function setJalali(raw: string) {
    const digits = raw.replace(/\D/g, "").slice(0, 4);
    const patch: Partial<PersonFormValues> = { birthYearJalali: digits };
    if (/^\d{4}$/.test(digits)) {
      const jy = Number(digits);
      if (isValidJalaliYear(jy)) {
        const gy = jalaliYearToGregorianYear(jy);
        if (gy != null) patch.birthYearGregorian = String(gy);
      }
    }
    onChange(patch);
  }

  function onNameBlur() {
    if (!values.nameEn.trim()) {
      const suggestion = suggestLatinFromName(values.name);
      if (suggestion) onChange({ nameEn: suggestion });
    }
  }

  return (
    <div className={cn("person-form", className)}>
      <div className="person-form__field person-form__field--hero">
        <Label htmlFor="person-full-name">
          {messages.personName}
          <span className="person-form__req" aria-hidden>
            *
          </span>
        </Label>
        <Input
          id="person-full-name"
          className="person-form__name-input"
          value={values.name}
          maxLength={300}
          disabled={lockCore}
          onChange={(e) => onChange({ name: e.target.value })}
          onBlur={onNameBlur}
          autoComplete="name"
        />
      </div>

      <div className="person-form__field">
        <Label htmlFor="person-latin-name">{messages.personNameLatin}</Label>
        <Input
          id="person-latin-name"
          value={values.nameEn}
          maxLength={300}
          dir="ltr"
          disabled={lockCore}
          onChange={(e) => onChange({ nameEn: e.target.value })}
          autoComplete="off"
        />
      </div>

      <div className="person-form__row">
        <div className="person-form__field">
          <Label htmlFor="person-nationality">
            {messages.personNationality}
          </Label>
          <SearchableSelect
            id="person-nationality"
            value={values.nationality || DEFAULT_NATIONALITY}
            options={countryOptions}
            disabled={lockCore}
            placeholder={messages.personNationality}
            searchPlaceholder={messages.personNationalitySearch}
            emptyLabel={messages.personNationalityEmpty}
            onChange={(nationality) => onChange({ nationality })}
            filterOptions={(_all, query) =>
              searchCountries(query, 50).map((c) => ({
                value: c.code,
                label: c.labelFa,
                meta: c.code,
              }))
            }
          />
        </div>
        <div className="person-form__field">
          <Label htmlFor="person-residence">{messages.personResidence}</Label>
          <Input
            id="person-residence"
            value={values.residence}
            maxLength={300}
            disabled={lockCore}
            onChange={(e) => onChange({ residence: e.target.value })}
          />
        </div>
      </div>

      <div className="person-form__row">
        <div className="person-form__field">
          <Label htmlFor="person-birth-g">
            {messages.personBirthYearGregorian}
          </Label>
          <Input
            id="person-birth-g"
            value={values.birthYearGregorian}
            inputMode="numeric"
            dir="ltr"
            maxLength={4}
            placeholder="YYYY"
            disabled={lockCore}
            onChange={(e) => setGregorian(e.target.value)}
          />
        </div>
        <div className="person-form__field">
          <Label htmlFor="person-birth-j">
            {messages.personBirthYearJalali}
          </Label>
          <Input
            id="person-birth-j"
            value={values.birthYearJalali}
            inputMode="numeric"
            dir="ltr"
            maxLength={4}
            placeholder="YYYY"
            disabled={lockCore}
            onChange={(e) => setJalali(e.target.value)}
          />
        </div>
      </div>

      <div className="person-form__field">
        <Label>{messages.personRoles}</Label>
        <MultiChipSelect
          options={PERSON_ROLE_OPTIONS}
          values={values.roles}
          disabled={lockCore}
          onChange={(roles) =>
            onChange({ roles: roles.length ? roles : ["author"] })
          }
        />
      </div>

      {photoSlot && !coreDisabled ? (
        <div className="person-form__field">
          <Label>{messages.personPhoto}</Label>
          {photoSlot}
        </div>
      ) : null}

      <div className="person-form__field">
        <Label>{messages.entityRating}</Label>
        <BookRating
          value={values.userRating}
          disabled={disabled}
          clearLabel={messages.entityRatingClear}
          onChange={(userRating) => onChange({ userRating })}
        />
      </div>

      <div className="person-form__field">
        <Label htmlFor="person-notes">{messages.personNotes}</Label>
        <textarea
          id="person-notes"
          className="person-form__textarea"
          rows={3}
          maxLength={2000}
          value={values.notes}
          disabled={disabled}
          onChange={(e) => onChange({ notes: e.target.value })}
        />
      </div>
    </div>
  );
}
