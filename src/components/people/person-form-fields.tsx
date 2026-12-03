"use client";

import { useEffect, useMemo, useRef } from "react";
import { BookRating } from "@/components/ui/book-rating";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MultiChipSelect } from "@/components/ui/multi-chip-select";
import {
  SearchableSelect,
  type SearchableSelectOption,
} from "@/components/ui/searchable-select";
import { CreatableSearchSelect } from "@/components/ui/creatable-search-select";
import { TagInput } from "@/components/ui/tag-input";
import { citiesForCountry } from "@/lib/catalogs/cities";
import {
  COUNTRIES,
  DEFAULT_NATIONALITY,
  searchCountries,
} from "@/lib/catalogs/countries";
import {
  ageAtDeath,
  deathYearFromDate,
} from "@/lib/catalogs/person-fields";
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
  birthPlace: string;
  deathYearGregorian: string;
  deathYearJalali: string;
  deathPlace: string;
  residenceCountry: string;
  residenceCity: string;
  residence: string;
  roles: string[];
  awards: string[];
  titles: string[];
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
    birthPlace: "",
    deathYearGregorian: "",
    deathYearJalali: "",
    deathPlace: "",
    residenceCountry: "",
    residenceCity: "",
    residence: "",
    roles: ["author"],
    awards: [],
    titles: [],
    notes: "",
    userRating: null,
  };
}

/** Accept 1–4 digit years (including pre-1000). */
export function parseYearInput(raw: string): number | null {
  const t = raw.trim();
  if (!t) return null;
  if (!/^\d{1,4}$/.test(t)) return NaN;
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

  const dgy = parseYearInput(values.deathYearGregorian);
  const djy = parseYearInput(values.deathYearJalali);
  if (Number.isNaN(dgy) || Number.isNaN(djy)) return "invalid_death_date";
  if (dgy != null && !isValidGregorianYear(dgy)) return "invalid_death_date";
  if (djy != null && !isValidJalaliYear(djy)) return "invalid_death_date";
  if (!birthYearsCompatible(dgy, djy)) return "invalid_death_date";
  if (dgy != null && gy != null && dgy < gy) return "invalid_death_date";
  return null;
}

/** Suggest Latin name only when the full name is already Latin script. */
export function suggestLatinFromName(name: string): string {
  const t = name.trim();
  if (!t) return "";
  if (/[\u0600-\u06FF]/.test(t)) return "";
  if (/[A-Za-z]/.test(t)) return t;
  return "";
}

function digitsOnly(raw: string, max = 4): string {
  return raw.replace(/\D/g, "").slice(0, max);
}

export function PersonFormFields({
  values,
  onChange,
  messages,
  disabled = false,
  coreDisabled = false,
  className,
  photoSlot,
  autoFocusName = false,
}: {
  values: PersonFormValues;
  onChange: (next: Partial<PersonFormValues>) => void;
  messages: Messages;
  disabled?: boolean;
  /** Lock shared identity fields; personal rating and notes stay editable. */
  coreDisabled?: boolean;
  className?: string;
  photoSlot?: React.ReactNode;
  autoFocusName?: boolean;
}) {
  const lockCore = disabled || coreDisabled;
  const nameRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!autoFocusName || lockCore) return;
    const el = nameRef.current;
    if (!el) return;
    el.focus();
    el.select();
  }, [autoFocusName, lockCore]);

  const countryOptions: SearchableSelectOption[] = useMemo(
    () =>
      COUNTRIES.map((c) => ({
        value: c.code,
        label: c.labelFa,
        meta: c.code,
      })),
    [],
  );

  const residenceCountryOptions: SearchableSelectOption[] = useMemo(
    () => [
      { value: "", label: messages.personResidenceCountryNone },
      ...countryOptions,
    ],
    [countryOptions, messages.personResidenceCountryNone],
  );

  const cityOptions = useMemo(() => {
    const list = citiesForCountry(values.residenceCountry || values.nationality);
    return list.map((city) => ({ value: city, label: city }));
  }, [values.residenceCountry, values.nationality]);

  const age = ageAtDeath(
    parseYearInput(values.birthYearGregorian),
    values.deathYearGregorian.trim(),
  );

  function syncDeathFromGregorian(digits: string) {
    const patch: Partial<PersonFormValues> = { deathYearGregorian: digits };
    if (/^\d{1,4}$/.test(digits)) {
      const gy = Number(digits);
      if (isValidGregorianYear(gy) && (digits.length === 4 || gy < 1000)) {
        const jy = gregorianYearToJalaliYear(gy);
        if (jy != null) patch.deathYearJalali = String(jy);
      }
    }
    onChange(patch);
  }

  function syncDeathFromJalali(digits: string) {
    const patch: Partial<PersonFormValues> = { deathYearJalali: digits };
    if (/^\d{1,4}$/.test(digits)) {
      const jy = Number(digits);
      if (isValidJalaliYear(jy) && (digits.length === 4 || jy < 1000)) {
        const gy = jalaliYearToGregorianYear(jy);
        if (gy != null) patch.deathYearGregorian = String(gy);
      }
    }
    onChange(patch);
  }

  function setGregorian(raw: string) {
    const digits = digitsOnly(raw);
    const patch: Partial<PersonFormValues> = {
      birthYearGregorian: digits,
    };
    if (/^\d{1,4}$/.test(digits)) {
      const gy = Number(digits);
      if (isValidGregorianYear(gy) && (digits.length === 4 || gy < 1000)) {
        const jy = gregorianYearToJalaliYear(gy);
        if (jy != null) patch.birthYearJalali = String(jy);
      }
    }
    onChange(patch);
  }

  function setJalali(raw: string) {
    const digits = digitsOnly(raw);
    const patch: Partial<PersonFormValues> = { birthYearJalali: digits };
    if (/^\d{1,4}$/.test(digits)) {
      const jy = Number(digits);
      if (isValidJalaliYear(jy) && (digits.length === 4 || jy < 1000)) {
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

  function onBirthPlaceBlur() {
    if (!values.residenceCity.trim() && !values.residenceCountry.trim()) {
      // Default residence to birth place when residence is still empty.
      if (values.birthPlace.trim() && !values.residence.trim()) {
        onChange({ residence: values.birthPlace.trim() });
      }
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
          ref={nameRef}
          id="person-full-name"
          className="person-form__name-input"
          value={values.name}
          maxLength={300}
          disabled={lockCore}
          onChange={(e) => onChange({ name: e.target.value })}
          onBlur={onNameBlur}
          autoComplete="name"
          autoFocus={autoFocusName}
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
          <Label htmlFor="person-birth-place">{messages.personBirthPlace}</Label>
          <Input
            id="person-birth-place"
            value={values.birthPlace}
            maxLength={300}
            disabled={lockCore}
            onChange={(e) => onChange({ birthPlace: e.target.value })}
            onBlur={onBirthPlaceBlur}
          />
        </div>
      </div>

      <div className="person-form__row">
        <div className="person-form__field">
          <Label htmlFor="person-res-country">
            {messages.personResidenceCountry}
          </Label>
          <SearchableSelect
            id="person-res-country"
            value={values.residenceCountry}
            options={residenceCountryOptions}
            disabled={lockCore}
            placeholder={messages.personResidenceCountry}
            searchPlaceholder={messages.personNationalitySearch}
            emptyLabel={messages.personNationalityEmpty}
            onChange={(residenceCountry) =>
              onChange({
                residenceCountry,
                residenceCity: values.residenceCity,
              })
            }
            filterOptions={(_all, query) => {
              const q = query.trim();
              const countries = searchCountries(q, 50).map((c) => ({
                value: c.code,
                label: c.labelFa,
                meta: c.code,
              }));
              if (!q) {
                return [
                  {
                    value: "",
                    label: messages.personResidenceCountryNone,
                  },
                  ...countries,
                ];
              }
              return countries;
            }}
          />
        </div>
        <div className="person-form__field">
          <Label htmlFor="person-res-city">
            {messages.personResidenceCity}
          </Label>
          <CreatableSearchSelect
            id="person-res-city"
            value={values.residenceCity}
            options={cityOptions}
            disabled={lockCore}
            placeholder={messages.personResidenceCity}
            searchPlaceholder={messages.personResidenceCitySearch}
            emptyLabel={messages.personResidenceCityEmpty}
            addLabel={(q) => messages.personResidenceCityAdd.replace("{q}", q)}
            onChange={(residenceCity) => onChange({ residenceCity })}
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
            placeholder={messages.personYearPlaceholder}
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
            placeholder={messages.personYearPlaceholder}
            disabled={lockCore}
            onChange={(e) => setJalali(e.target.value)}
          />
        </div>
      </div>

      <div className="person-form__row">
        <div className="person-form__field">
          <Label htmlFor="person-death-g">
            {messages.personDeathYearGregorian}
          </Label>
          <Input
            id="person-death-g"
            value={values.deathYearGregorian}
            inputMode="numeric"
            dir="ltr"
            maxLength={4}
            placeholder={messages.personYearPlaceholder}
            disabled={lockCore}
            onChange={(e) => syncDeathFromGregorian(digitsOnly(e.target.value))}
          />
        </div>
        <div className="person-form__field">
          <Label htmlFor="person-death-j">
            {messages.personDeathYearJalali}
          </Label>
          <Input
            id="person-death-j"
            value={values.deathYearJalali}
            inputMode="numeric"
            dir="ltr"
            maxLength={4}
            placeholder={messages.personYearPlaceholder}
            disabled={lockCore}
            onChange={(e) => syncDeathFromJalali(digitsOnly(e.target.value))}
          />
        </div>
      </div>

      <div className="person-form__row">
        <div className="person-form__field">
          <Label htmlFor="person-death-place">{messages.personDeathPlace}</Label>
          <Input
            id="person-death-place"
            value={values.deathPlace}
            maxLength={300}
            disabled={lockCore}
            onChange={(e) => onChange({ deathPlace: e.target.value })}
          />
        </div>
        <div className="person-form__field">
          <Label>{messages.personAgeAtDeath}</Label>
          <p className="person-form__age" aria-live="polite">
            {age != null
              ? messages.personAgeAtDeathValue.replace("{n}", String(age))
              : messages.personAgeAtDeathEmpty}
          </p>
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

      <div className="person-form__field">
        <Label>{messages.personTitles}</Label>
        <TagInput
          values={values.titles}
          disabled={lockCore}
          placeholder={messages.personTitlesPlaceholder}
          onChange={(titles) => onChange({ titles })}
        />
      </div>

      <div className="person-form__field">
        <Label>{messages.personAwards}</Label>
        <TagInput
          values={values.awards}
          disabled={lockCore}
          placeholder={messages.personAwardsPlaceholder}
          onChange={(awards) => onChange({ awards })}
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

export function deathDateFromForm(values: PersonFormValues): string {
  const gy = parseYearInput(values.deathYearGregorian);
  if (gy == null || Number.isNaN(gy)) return "";
  return String(gy);
}

export function deathYearsFromDeathDate(deathDate: string | null | undefined): {
  deathYearGregorian: string;
  deathYearJalali: string;
} {
  const gy = deathYearFromDate(deathDate);
  if (gy == null) return { deathYearGregorian: "", deathYearJalali: "" };
  const jy = gregorianYearToJalaliYear(gy);
  return {
    deathYearGregorian: String(gy),
    deathYearJalali: jy != null ? String(jy) : "",
  };
}
