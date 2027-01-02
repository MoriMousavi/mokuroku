"use client";

import { useEffect, useMemo, useRef } from "react";
import { BookRating } from "@/components/ui/book-rating";
import { HonorPicker, RatingWithHonor } from "@/components/ui/honor-picker";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MultiChipSelect } from "@/components/ui/multi-chip-select";
import {
  SearchableSelect,
  type SearchableSelectOption,
} from "@/components/ui/searchable-select";
import { CreatableSearchSelect } from "@/components/ui/creatable-search-select";
import { CountryFlag } from "@/components/marks/country-flag";
import { CatalogWorkEditor } from "@/components/catalog/catalog-work-fields";
import type { CatalogWork } from "@/lib/catalogs/catalog-works";
import { TagInput } from "@/components/ui/tag-input";
import { MAJOR_AWARDS } from "@/lib/catalogs/awards";
import { citiesForCountry } from "@/lib/catalogs/cities";
import {
  COUNTRIES,
  DEFAULT_NATIONALITY,
  searchCountries,
} from "@/lib/catalogs/countries";
import {
  ageAtDeath,
  composePlace,
  deathYearFromDate,
} from "@/lib/catalogs/person-fields";
import { PERSON_ROLE_OPTIONS } from "@/lib/catalogs/person-roles";
import type { RelatedLink } from "@/lib/catalogs/related-links";
import {
  gregorianYearToHijriYear,
  hijriYearToGregorianYear,
  isValidHijriYear,
} from "@/lib/dates/hijri";
import {
  gregorianYearToJalaliYear,
  isValidGregorianYear,
  isValidJalaliYear,
  jalaliYearToGregorianYear,
  yearsCompatible,
} from "@/lib/dates/jalali";
import type { Messages } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export type PersonFormValues = {
  name: string;
  nameEn: string;
  nationality: string;
  birthYearGregorian: string;
  birthYearJalali: string;
  birthYearHijri: string;
  birthBeforeChrist: boolean;
  birthPlace: string;
  birthCountry: string;
  birthCity: string;
  deathEnabled: boolean;
  deathYearGregorian: string;
  deathYearJalali: string;
  deathYearHijri: string;
  deathBeforeChrist: boolean;
  deathPlace: string;
  deathCountry: string;
  deathCity: string;
  residenceCountry: string;
  residenceCity: string;
  residence: string;
  roles: string[];
  awards: string[];
  titles: string[];
  works: CatalogWork[];
  relatedLinks: RelatedLink[];
  mythicTier: string;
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
    birthYearHijri: "",
    birthBeforeChrist: false,
    birthPlace: "",
    birthCountry: "",
    birthCity: "",
    deathEnabled: false,
    deathYearGregorian: "",
    deathYearJalali: "",
    deathYearHijri: "",
    deathBeforeChrist: false,
    deathPlace: "",
    deathCountry: "",
    deathCity: "",
    residenceCountry: "",
    residenceCity: "",
    residence: "",
    roles: ["author"],
    awards: [],
    titles: [],
    works: [],
    relatedLinks: [],
    mythicTier: "",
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

function checkYearTrio(
  gregorianRaw: string,
  jalaliRaw: string,
  hijriRaw: string,
  beforeChrist: boolean,
  kind: "birth" | "death",
): string | null {
  const bad = kind === "birth" ? "invalid_birth_year" : "invalid_death_date";
  const mismatch = kind === "birth" ? "birth_years_mismatch" : "invalid_death_date";
  const gy = parseYearInput(gregorianRaw);
  if (beforeChrist) {
    if (Number.isNaN(gy)) return bad;
    if (gy != null && !isValidGregorianYear(gy)) return bad;
    return null;
  }
  const jy = parseYearInput(jalaliRaw);
  const hy = parseYearInput(hijriRaw);
  if (Number.isNaN(gy) || Number.isNaN(jy) || Number.isNaN(hy)) return bad;
  if (gy != null && !isValidGregorianYear(gy)) return bad;
  if (jy != null && !isValidJalaliYear(jy)) return bad;
  if (hy != null && !isValidHijriYear(hy)) return bad;
  if (!yearsCompatible(gy, jy, hy)) return mismatch;
  return null;
}

export function validatePersonForm(values: PersonFormValues): string | null {
  if (!values.name.trim()) return "name_required";
  const birthError = checkYearTrio(
    values.birthYearGregorian,
    values.birthYearJalali,
    values.birthYearHijri,
    values.birthBeforeChrist,
    "birth",
  );
  if (birthError) return birthError;

  if (values.deathEnabled) {
    const deathError = checkYearTrio(
      values.deathYearGregorian,
      values.deathYearJalali,
      values.deathYearHijri,
      values.deathBeforeChrist,
      "death",
    );
    if (deathError) return deathError;
    const gy = parseYearInput(values.birthYearGregorian);
    const dgy = parseYearInput(values.deathYearGregorian);
    if (gy != null && dgy != null) {
      if (!values.birthBeforeChrist && values.deathBeforeChrist) {
        return "death_before_birth";
      }
      if (
        values.birthBeforeChrist === values.deathBeforeChrist &&
        (values.birthBeforeChrist ? dgy > gy : dgy < gy)
      ) {
        return "death_before_birth";
      }
    }
  }
  return null;
}

export function suggestLatinFromName(name: string): string {
  const t = name.trim();
  if (!t) return "";
  if (/[\u0600-\u06FF]/.test(t)) return "";
  if (/[A-Za-z]/.test(t)) return t;
  return "";
}

const EASTERN_DIGITS: Record<string, string> = {
  "۰": "0",
  "۱": "1",
  "۲": "2",
  "۳": "3",
  "۴": "4",
  "۵": "5",
  "۶": "6",
  "۷": "7",
  "۸": "8",
  "۹": "9",
  "٠": "0",
  "١": "1",
  "٢": "2",
  "٣": "3",
  "٤": "4",
  "٥": "5",
  "٦": "6",
  "٧": "7",
  "٨": "8",
  "٩": "9",
};

function digitsOnly(raw: string, max = 4): string {
  let out = "";
  for (const ch of raw) {
    const mapped = EASTERN_DIGITS[ch] ?? (/[0-9]/.test(ch) ? ch : "");
    if (mapped) out += mapped;
    if (out.length >= max) break;
  }
  return out;
}

function syncCalendars(
  digits: string,
  from: "g" | "j" | "h",
): { g?: string; j?: string; h?: string } {
  if (!digits) {
    if (from === "g") return { j: "", h: "" };
    if (from === "j") return { g: "", h: "" };
    return { g: "", j: "" };
  }
  // 1–2 digits are still being typed (prefix of a longer year).
  // 3- and 4-digit years are complete and convert.
  if (digits.length < 3) return {};
  const n = Number(digits);
  if (from === "g") {
    if (!isValidGregorianYear(n)) return {};
    const jy = gregorianYearToJalaliYear(n);
    const hy = gregorianYearToHijriYear(n);
    return {
      j: jy != null ? String(jy) : "",
      h: hy != null ? String(hy) : "",
    };
  }
  if (from === "j") {
    if (!isValidJalaliYear(n)) return {};
    const gy = jalaliYearToGregorianYear(n);
    if (gy == null) return {};
    const hy = gregorianYearToHijriYear(gy);
    return { g: String(gy), h: hy != null ? String(hy) : "" };
  }
  if (!isValidHijriYear(n)) return {};
  const gy = hijriYearToGregorianYear(n);
  if (gy == null) return {};
  const jy = gregorianYearToJalaliYear(gy);
  return { g: String(gy), j: jy != null ? String(jy) : "" };
}

function CalendarYearFields({
  kind,
  idPrefix,
  beforeChrist,
  gregorian,
  jalali,
  hijri,
  disabled,
  messages,
  onChange,
}: {
  kind: "birth" | "death";
  idPrefix: string;
  beforeChrist: boolean;
  gregorian: string;
  jalali: string;
  hijri: string;
  disabled: boolean;
  messages: Messages;
  onChange: (next: Partial<PersonFormValues>) => void;
}) {
  const jalaliLabel =
    kind === "birth"
      ? messages.personBirthYearJalali
      : messages.personDeathYearJalali;
  const gregorianLabel =
    kind === "birth"
      ? messages.personBirthYearGregorian
      : messages.personDeathYearGregorian;
  const hijriLabel =
    kind === "birth"
      ? messages.personBirthYearHijri
      : messages.personDeathYearHijri;

  function edit(from: "g" | "j" | "h", raw: string) {
    const digits = digitsOnly(raw);
    const sync = syncCalendars(digits, from);
    onChange(
      yearPatch(kind, {
        g: from === "g" ? digits : sync.g,
        j: from === "j" ? digits : sync.j,
        h: from === "h" ? digits : sync.h,
      }),
    );
  }

  return (
    <>
      <label className="person-form__check">
        <input
          type="checkbox"
          checked={beforeChrist}
          disabled={disabled}
          onChange={(e) => {
            const on = e.target.checked;
            if (on) {
              onChange(yearPatch(kind, { bce: true, j: "", h: "" }));
              return;
            }
            const sync = syncCalendars(gregorian, "g");
            onChange(
              yearPatch(kind, { bce: false, j: sync.j ?? "", h: sync.h ?? "" }),
            );
          }}
        />
        {messages.personBeforeChrist}
      </label>
      {beforeChrist ? (
        <>
          <div className="person-form__field">
            <Label htmlFor={`${idPrefix}-bce`}>
              {messages.personBeforeChristYear}
            </Label>
            <Input
              id={`${idPrefix}-bce`}
              value={gregorian}
              inputMode="numeric"
              dir="ltr"
              maxLength={4}
              placeholder="480"
              disabled={disabled}
              onChange={(e) =>
                onChange(yearPatch(kind, { g: digitsOnly(e.target.value) }))
              }
            />
          </div>
          <p className="person-form__hint type-secondary">
            {messages.personBeforeChristHint}
          </p>
        </>
      ) : (
        <>
          <div className="person-form__row person-form__row--years">
            <div className="person-form__field">
              <Label htmlFor={`${idPrefix}-j`}>{jalaliLabel}</Label>
              <Input
                id={`${idPrefix}-j`}
                value={jalali}
                inputMode="numeric"
                dir="ltr"
                maxLength={4}
                placeholder="۱۳۱۹"
                disabled={disabled}
                onChange={(e) => edit("j", e.target.value)}
              />
            </div>
            <div className="person-form__field">
              <Label htmlFor={`${idPrefix}-g`}>{gregorianLabel}</Label>
              <Input
                id={`${idPrefix}-g`}
                value={gregorian}
                inputMode="numeric"
                dir="ltr"
                maxLength={4}
                placeholder="1940"
                disabled={disabled}
                onChange={(e) => edit("g", e.target.value)}
              />
            </div>
            <div className="person-form__field">
              <Label htmlFor={`${idPrefix}-h`}>{hijriLabel}</Label>
              <Input
                id={`${idPrefix}-h`}
                value={hijri}
                inputMode="numeric"
                dir="ltr"
                maxLength={4}
                placeholder="1359"
                disabled={disabled}
                onChange={(e) => edit("h", e.target.value)}
              />
            </div>
          </div>
          <p className="person-form__hint type-secondary">
            {messages.personYearConvertHint}
          </p>
        </>
      )}
    </>
  );
}

function yearPatch(
  kind: "birth" | "death",
  patch: { g?: string; j?: string; h?: string; bce?: boolean },
): Partial<PersonFormValues> {
  if (kind === "birth") {
    return {
      ...(patch.g !== undefined ? { birthYearGregorian: patch.g } : {}),
      ...(patch.j !== undefined ? { birthYearJalali: patch.j } : {}),
      ...(patch.h !== undefined ? { birthYearHijri: patch.h } : {}),
      ...(patch.bce !== undefined ? { birthBeforeChrist: patch.bce } : {}),
    };
  }
  return {
    ...(patch.g !== undefined ? { deathYearGregorian: patch.g } : {}),
    ...(patch.j !== undefined ? { deathYearJalali: patch.j } : {}),
    ...(patch.h !== undefined ? { deathYearHijri: patch.h } : {}),
    ...(patch.bce !== undefined ? { deathBeforeChrist: patch.bce } : {}),
  };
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
  countryUsage,
  cityUsage,
}: {
  values: PersonFormValues;
  onChange: (next: Partial<PersonFormValues>) => void;
  messages: Messages;
  disabled?: boolean;
  coreDisabled?: boolean;
  className?: string;
  photoSlot?: React.ReactNode;
  autoFocusName?: boolean;
  countryUsage?: Record<string, number>;
  cityUsage?: Record<string, number>;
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
      searchCountries("", 200, countryUsage).map((c) => ({
        value: c.code,
        label: c.labelFa,
        icon: <CountryFlag code={c.code} />,
      })),
    [countryUsage],
  );

  const residenceCountryOptions: SearchableSelectOption[] = useMemo(
    () => [
      { value: "", label: messages.personResidenceCountryNone },
      ...countryOptions,
    ],
    [countryOptions, messages.personResidenceCountryNone],
  );

  const cityOptionsFor = (country: string) =>
    citiesForCountry(country || values.nationality, cityUsage).map((city) => ({
      value: city,
      label: city,
    }));

  const age = values.deathEnabled
    ? ageAtDeath(
        parseYearInput(values.birthYearGregorian),
        values.deathYearGregorian.trim(),
      )
    : null;

  function applyBirthPlaceDefaults(patch: Partial<PersonFormValues>) {
    const nextBirthPlace =
      patch.birthPlace !== undefined
        ? patch.birthPlace
        : composePlace({
            city: patch.birthCity ?? values.birthCity,
            country: patch.birthCountry ?? values.birthCountry,
            fallback: values.birthPlace,
          });
    if (patch.birthCity !== undefined || patch.birthCountry !== undefined) {
      patch.birthPlace = nextBirthPlace;
    }
    // Default residence + death place from birth when those are still empty.
    const resEmpty =
      !values.residenceCountry.trim() &&
      !values.residenceCity.trim() &&
      !values.residence.trim();
    if (resEmpty && nextBirthPlace.trim()) {
      if (patch.birthCountry !== undefined && !values.residenceCountry) {
        patch.residenceCountry = patch.birthCountry;
      }
      if (patch.birthCity !== undefined && !values.residenceCity) {
        patch.residenceCity = patch.birthCity;
      }
      if (!values.residence.trim()) patch.residence = nextBirthPlace.trim();
    }
    const deathEmpty =
      !values.deathPlace.trim() &&
      !values.deathCountry.trim() &&
      !values.deathCity.trim();
    if (deathEmpty && nextBirthPlace.trim()) {
      if (patch.birthCountry !== undefined) patch.deathCountry = patch.birthCountry;
      if (patch.birthCity !== undefined) patch.deathCity = patch.birthCity;
      patch.deathPlace = nextBirthPlace.trim();
    }
    return patch;
  }

  function onNameBlur() {
    if (!values.nameEn.trim()) {
      const suggestion = suggestLatinFromName(values.name);
      if (suggestion) onChange({ nameEn: suggestion });
    }
  }

  function setLink(index: number, partial: Partial<RelatedLink>) {
    const next = values.relatedLinks.map((l, i) =>
      i === index ? { ...l, ...partial } : l,
    );
    onChange({ relatedLinks: next });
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
              searchCountries(query, 50, countryUsage).map((c) => ({
                value: c.code,
                label: c.labelFa,
                icon: <CountryFlag code={c.code} />,
              }))
            }
          />
        </div>
      </div>

      <div className="person-form__row">
        <div className="person-form__field">
          <Label>{messages.personBirthCountry}</Label>
          <SearchableSelect
            value={values.birthCountry}
            options={residenceCountryOptions}
            disabled={lockCore}
            placeholder={messages.personBirthCountry}
            searchPlaceholder={messages.personNationalitySearch}
            emptyLabel={messages.personNationalityEmpty}
            onChange={(birthCountry) =>
              onChange(applyBirthPlaceDefaults({ birthCountry }))
            }
            filterOptions={(_all, query) => {
              const countries = searchCountries(query, 50, countryUsage).map(
                (c) => ({
                  value: c.code,
                  label: c.labelFa,
                  icon: <CountryFlag code={c.code} />,
                }),
              );
              if (!query.trim()) {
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
          <Label>{messages.personBirthCity}</Label>
          <CreatableSearchSelect
            value={values.birthCity}
            options={cityOptionsFor(values.birthCountry)}
            disabled={lockCore}
            placeholder={messages.personBirthCity}
            searchPlaceholder={messages.personResidenceCitySearch}
            emptyLabel={messages.personResidenceCityEmpty}
            addLabel={(q) => messages.personResidenceCityAdd.replace("{q}", q)}
            onChange={(birthCity) =>
              onChange(applyBirthPlaceDefaults({ birthCity }))
            }
          />
        </div>
      </div>

      <CalendarYearFields
        kind="birth"
        idPrefix="person-birth"
        beforeChrist={values.birthBeforeChrist}
        gregorian={values.birthYearGregorian}
        jalali={values.birthYearJalali}
        hijri={values.birthYearHijri}
        disabled={lockCore}
        messages={messages}
        onChange={onChange}
      />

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
            onChange={(residenceCountry) => onChange({ residenceCountry })}
            filterOptions={(_all, query) => {
              const countries = searchCountries(query, 50, countryUsage).map(
                (c) => ({
                  value: c.code,
                  label: c.labelFa,
                  icon: <CountryFlag code={c.code} />,
                }),
              );
              if (!query.trim()) {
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
            options={cityOptionsFor(values.residenceCountry)}
            disabled={lockCore}
            placeholder={messages.personResidenceCity}
            searchPlaceholder={messages.personResidenceCitySearch}
            emptyLabel={messages.personResidenceCityEmpty}
            addLabel={(q) => messages.personResidenceCityAdd.replace("{q}", q)}
            onChange={(residenceCity) => onChange({ residenceCity })}
          />
        </div>
      </div>

      <label className="person-form__check">
        <input
          type="checkbox"
          checked={values.deathEnabled}
          disabled={lockCore}
          onChange={(e) => {
            const deathEnabled = e.target.checked;
            onChange(
              deathEnabled
                ? { deathEnabled: true }
                : {
                    deathEnabled: false,
                    deathBeforeChrist: false,
                    deathYearGregorian: "",
                    deathYearJalali: "",
                    deathYearHijri: "",
                    deathPlace: "",
                    deathCountry: "",
                    deathCity: "",
                  },
            );
          }}
        />
        {messages.personDeathToggle}
      </label>

      {values.deathEnabled ? (
        <>
          <CalendarYearFields
            kind="death"
            idPrefix="person-death"
            beforeChrist={values.deathBeforeChrist}
            gregorian={values.deathYearGregorian}
            jalali={values.deathYearJalali}
            hijri={values.deathYearHijri}
            disabled={lockCore}
            messages={messages}
            onChange={onChange}
          />
          <div className="person-form__row">
            <div className="person-form__field">
              <Label>{messages.personDeathCountry}</Label>
              <SearchableSelect
                value={values.deathCountry}
                options={residenceCountryOptions}
                disabled={lockCore}
                placeholder={messages.personDeathCountry}
                searchPlaceholder={messages.personNationalitySearch}
                emptyLabel={messages.personNationalityEmpty}
                onChange={(deathCountry) =>
                  onChange({
                    deathCountry,
                    deathPlace: composePlace({
                      city: values.deathCity,
                      country: deathCountry,
                      fallback: values.deathPlace,
                    }),
                  })
                }
                filterOptions={(_all, query) =>
                  searchCountries(query, 50, countryUsage).map((c) => ({
                    value: c.code,
                    label: c.labelFa,
                    icon: <CountryFlag code={c.code} />,
                  }))
                }
              />
            </div>
            <div className="person-form__field">
              <Label>{messages.personDeathCity}</Label>
              <CreatableSearchSelect
                value={values.deathCity}
                options={cityOptionsFor(values.deathCountry)}
                disabled={lockCore}
                placeholder={messages.personDeathCity}
                searchPlaceholder={messages.personResidenceCitySearch}
                emptyLabel={messages.personResidenceCityEmpty}
                addLabel={(q) =>
                  messages.personResidenceCityAdd.replace("{q}", q)
                }
                onChange={(deathCity) =>
                  onChange({
                    deathCity,
                    deathPlace: composePlace({
                      city: deathCity,
                      country: values.deathCountry,
                      fallback: values.deathPlace,
                    }),
                  })
                }
              />
            </div>
          </div>
          <div className="person-form__field">
            <Label>{messages.personAgeAtDeath}</Label>
            <p className="person-form__age" aria-live="polite">
              {age != null
                ? messages.personAgeAtDeathValue.replace("{n}", String(age))
                : messages.personAgeAtDeathEmpty}
            </p>
          </div>
        </>
      ) : null}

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
          suggestions={[...MAJOR_AWARDS]}
          onChange={(awards) => onChange({ awards })}
        />
      </div>

      <div className="person-form__field">
        <Label>{messages.personProfileBooks}</Label>
        <CatalogWorkEditor
          works={values.works}
          disabled={lockCore}
          messages={messages}
          onChange={(works) => onChange({ works })}
        />
      </div>

      <div className="person-form__field">
        <Label>{messages.personRelatedLinks}</Label>
        <div className="person-form__links">
          {values.relatedLinks.map((link, index) => (
            <div key={index} className="person-form__link-row">
              <Input
                value={link.Label}
                disabled={lockCore}
                placeholder={messages.personLinkLabel}
                onChange={(e) => setLink(index, { Label: e.target.value })}
              />
              <Input
                value={link.Url}
                disabled={lockCore}
                dir="ltr"
                placeholder={messages.personLinkUrl}
                onChange={(e) => setLink(index, { Url: e.target.value })}
              />
              <button
                type="button"
                className="directory-card__text-btn is-danger"
                disabled={lockCore}
                onClick={() =>
                  onChange({
                    relatedLinks: values.relatedLinks.filter(
                      (_, i) => i !== index,
                    ),
                  })
                }
              >
                {messages.personLinkRemove}
              </button>
            </div>
          ))}
          <button
            type="button"
            className="directory-card__text-btn"
            disabled={lockCore || values.relatedLinks.length >= 20}
            onClick={() =>
              onChange({
                relatedLinks: [
                  ...values.relatedLinks,
                  { Label: "", Url: "" },
                ],
              })
            }
          >
            {messages.personLinkAdd}
          </button>
        </div>
      </div>

      {photoSlot && !coreDisabled ? (
        <div className="person-form__field">
          <Label>{messages.personPhoto}</Label>
          {photoSlot}
        </div>
      ) : null}

      <div className="person-form__field">
        <Label>{messages.entityRating}</Label>
        <RatingWithHonor
          honor={
            <HonorPicker
              title={messages.personHonorTitle}
              value={values.mythicTier}
              scoreLabel={messages.personHonorScore}
              goldLabel={messages.personHonorGold}
              silverLabel={messages.personHonorSilver}
              bronzeLabel={messages.personHonorBronze}
              disabled={disabled || lockCore}
              onChange={(mythicTier) => onChange({ mythicTier })}
            />
          }
        >
          <BookRating
            value={values.userRating}
            disabled={disabled}
            clearLabel={messages.entityRatingClear}
            onChange={(userRating) => onChange({ userRating })}
          />
        </RatingWithHonor>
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
  if (!values.deathEnabled) return "";
  const gy = parseYearInput(values.deathYearGregorian);
  if (gy == null || Number.isNaN(gy)) return "";
  return String(gy);
}

export function deathYearsFromDeathDate(deathDate: string | null | undefined): {
  deathYearGregorian: string;
  deathYearJalali: string;
  deathYearHijri: string;
  deathEnabled: boolean;
} {
  const gy = deathYearFromDate(deathDate);
  if (gy == null) {
    return {
      deathYearGregorian: "",
      deathYearJalali: "",
      deathYearHijri: "",
      deathEnabled: false,
    };
  }
  const jy = gregorianYearToJalaliYear(gy);
  const hy = gregorianYearToHijriYear(gy);
  return {
    deathYearGregorian: String(gy),
    deathYearJalali: jy != null ? String(jy) : "",
    deathYearHijri: hy != null ? String(hy) : "",
    deathEnabled: true,
  };
}
