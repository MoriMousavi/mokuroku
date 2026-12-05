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
  birthCountry: string;
  birthCity: string;
  deathEnabled: boolean;
  deathYearGregorian: string;
  deathYearJalali: string;
  deathPlace: string;
  deathCountry: string;
  deathCity: string;
  residenceCountry: string;
  residenceCity: string;
  residence: string;
  roles: string[];
  awards: string[];
  titles: string[];
  works: string[];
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
    birthPlace: "",
    birthCountry: "",
    birthCity: "",
    deathEnabled: false,
    deathYearGregorian: "",
    deathYearJalali: "",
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

export function validatePersonForm(values: PersonFormValues): string | null {
  if (!values.name.trim()) return "name_required";
  const gy = parseYearInput(values.birthYearGregorian);
  const jy = parseYearInput(values.birthYearJalali);
  if (Number.isNaN(gy) || Number.isNaN(jy)) return "invalid_birth_year";
  if (gy != null && !isValidGregorianYear(gy)) return "invalid_birth_year";
  if (jy != null && !isValidJalaliYear(jy)) return "invalid_birth_year";
  if (!birthYearsCompatible(gy, jy)) return "birth_years_mismatch";

  if (values.deathEnabled) {
    const dgy = parseYearInput(values.deathYearGregorian);
    const djy = parseYearInput(values.deathYearJalali);
    if (Number.isNaN(dgy) || Number.isNaN(djy)) return "invalid_death_date";
    if (dgy != null && !isValidGregorianYear(dgy)) return "invalid_death_date";
    if (djy != null && !isValidJalaliYear(djy)) return "invalid_death_date";
    if (!birthYearsCompatible(dgy, djy)) return "invalid_death_date";
    if (dgy != null && gy != null && dgy < gy) return "invalid_death_date";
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

function syncYearPair(
  digits: string,
  from: "g" | "j",
): { g?: string; j?: string } {
  if (!digits) return from === "g" ? { j: "" } : { g: "" };
  if (!/^\d{1,4}$/.test(digits)) return {};
  const n = Number(digits);
  // Convert only on a finished year: 4 digits, or a short year (<1000) with
  // 3–4 digits. Partial prefixes like "1"/"19"/"194" must not call jalaali-js.
  const ready = digits.length === 4 || (n < 1000 && digits.length >= 3);
  if (!ready) return {};
  if (from === "g") {
    if (!isValidGregorianYear(n)) return {};
    const jy = gregorianYearToJalaliYear(n);
    return jy != null ? { j: String(jy) } : {};
  }
  if (!isValidJalaliYear(n)) return {};
  const gy = jalaliYearToGregorianYear(n);
  return gy != null ? { g: String(gy) } : {};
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
        meta: c.code,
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
                meta: c.code,
              }))
            }
          />
        </div>
        <div className="person-form__field">
          <Label>{messages.personMythicTier}</Label>
          <select
            className="scheme-select"
            value={values.mythicTier}
            disabled={lockCore}
            onChange={(e) => onChange({ mythicTier: e.target.value })}
          >
            <option value="">{messages.personMythicNone}</option>
            <option value="gold">{messages.personMythicGold}</option>
            <option value="silver">{messages.personMythicSilver}</option>
            <option value="bronze">{messages.personMythicBronze}</option>
          </select>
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
                  meta: c.code,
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

      <div className="person-form__row">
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
            placeholder="۱۳۱۹ / 1319"
            disabled={lockCore}
            onChange={(e) => {
              const digits = digitsOnly(e.target.value);
              const sync = syncYearPair(digits, "j");
              onChange({
                birthYearJalali: digits,
                ...(sync.g !== undefined ? { birthYearGregorian: sync.g } : {}),
              });
            }}
          />
        </div>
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
            placeholder="1940"
            disabled={lockCore}
            onChange={(e) => {
              const digits = digitsOnly(e.target.value);
              const sync = syncYearPair(digits, "g");
              onChange({
                birthYearGregorian: digits,
                ...(sync.j !== undefined ? { birthYearJalali: sync.j } : {}),
              });
            }}
          />
        </div>
      </div>
      <p className="person-form__hint type-secondary">
        {messages.personYearConvertHint}
      </p>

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
                  meta: c.code,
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
                    deathYearGregorian: "",
                    deathYearJalali: "",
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
          <div className="person-form__row">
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
                placeholder="۱۴۰۰ / 1400"
                disabled={lockCore}
                onChange={(e) => {
                  const digits = digitsOnly(e.target.value);
                  const sync = syncYearPair(digits, "j");
                  onChange({
                    deathYearJalali: digits,
                    ...(sync.g !== undefined
                      ? { deathYearGregorian: sync.g }
                      : {}),
                  });
                }}
              />
            </div>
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
                placeholder="2021"
                disabled={lockCore}
                onChange={(e) => {
                  const digits = digitsOnly(e.target.value);
                  const sync = syncYearPair(digits, "g");
                  onChange({
                    deathYearGregorian: digits,
                    ...(sync.j !== undefined
                      ? { deathYearJalali: sync.j }
                      : {}),
                  });
                }}
              />
            </div>
          </div>
          <p className="person-form__hint type-secondary">
            {messages.personYearConvertHint}
          </p>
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
                    meta: c.code,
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
        <Label>{messages.personWorks}</Label>
        <TagInput
          values={values.works}
          disabled={lockCore}
          placeholder={messages.personWorksPlaceholder}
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
  if (!values.deathEnabled) return "";
  const gy = parseYearInput(values.deathYearGregorian);
  if (gy == null || Number.isNaN(gy)) return "";
  return String(gy);
}

export function deathYearsFromDeathDate(deathDate: string | null | undefined): {
  deathYearGregorian: string;
  deathYearJalali: string;
  deathEnabled: boolean;
} {
  const gy = deathYearFromDate(deathDate);
  if (gy == null) {
    return {
      deathYearGregorian: "",
      deathYearJalali: "",
      deathEnabled: false,
    };
  }
  const jy = gregorianYearToJalaliYear(gy);
  return {
    deathYearGregorian: String(gy),
    deathYearJalali: jy != null ? String(jy) : "",
    deathEnabled: true,
  };
}
