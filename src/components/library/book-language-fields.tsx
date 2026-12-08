"use client";

import { useMemo } from "react";
import { Label } from "@/components/ui/label";
import {
  SearchableSelect,
  type SearchableSelectOption,
} from "@/components/ui/searchable-select";
import { NamePicker } from "@/components/library/name-picker";
import {
  TranslatorRatings,
  type TranslatorCredit,
} from "@/components/library/translator-ratings";
import type { Messages } from "@/lib/i18n";
import {
  DEFAULT_LANGUAGE_CODE,
  ISO_639_1_LANGUAGES,
  normalizeLanguageCode,
  searchLanguages,
} from "@/lib/languages";

export type BookLanguageValues = {
  isTranslation: boolean;
  originalLanguage: string;
  sourceLanguage: string;
  contentLanguage: string;
  translator: string;
};

export function BookLanguageFields({
  values,
  onChange,
  messages,
  disabled = false,
  translatorPeople = [],
  onTranslatorRated,
}: {
  values: BookLanguageValues;
  onChange: (next: Partial<BookLanguageValues>) => void;
  messages: Messages;
  disabled?: boolean;
  translatorPeople?: TranslatorCredit[];
  onTranslatorRated?: (personID: string, rating: number | null) => void;
}) {
  const options = useMemo(
    () =>
      ISO_639_1_LANGUAGES.map((lang) => ({
        value: lang.code,
        label: lang.nameFa,
        meta: lang.code.toUpperCase(),
      })),
    [],
  );

  function filterOptions(
    _all: SearchableSelectOption[],
    query: string,
  ): SearchableSelectOption[] {
    return searchLanguages(query, 50).map((lang) => ({
      value: lang.code,
      label: lang.nameFa,
      meta: lang.code.toUpperCase(),
    }));
  }

  function setOriginal(code: string) {
    const originalLanguage = normalizeLanguageCode(code);
    const patch: Partial<BookLanguageValues> = { originalLanguage };
    if (
      values.isTranslation &&
      (!values.sourceLanguage ||
        values.sourceLanguage === values.originalLanguage)
    ) {
      patch.sourceLanguage = originalLanguage;
    }
    if (!values.isTranslation) {
      patch.contentLanguage = originalLanguage;
    }
    onChange(patch);
  }

  function setTranslation(on: boolean) {
    if (on) {
      onChange({
        isTranslation: true,
        sourceLanguage:
          values.sourceLanguage ||
          values.originalLanguage ||
          DEFAULT_LANGUAGE_CODE,
        contentLanguage: values.contentLanguage || DEFAULT_LANGUAGE_CODE,
      });
      return;
    }
    // Keep prior source/content in state/DB; only flip the flag and
    // align edition content language with the work's original for display save.
    onChange({
      isTranslation: false,
      contentLanguage: values.originalLanguage || DEFAULT_LANGUAGE_CODE,
    });
  }

  return (
    <div className="book-lang">
      <div className="book-lang__field">
        <Label>{messages.bookOriginalLanguage}</Label>
        <SearchableSelect
          value={normalizeLanguageCode(values.originalLanguage)}
          options={options}
          filterOptions={filterOptions}
          disabled={disabled}
          placeholder={messages.bookLanguageSearch}
          searchPlaceholder={messages.bookLanguageSearch}
          emptyLabel={messages.bookLanguageEmpty}
          onChange={setOriginal}
        />
        <p className="book-lang__hint">{messages.bookOriginalLanguageHint}</p>
      </div>

      <label className="book-lang__toggle">
        <input
          type="checkbox"
          checked={values.isTranslation}
          disabled={disabled}
          onChange={(e) => setTranslation(e.target.checked)}
        />
        <span>{messages.bookIsTranslation}</span>
      </label>

      {values.isTranslation ? (
        <div className="book-lang__extra">
          <div className="book-lang__field">
            <Label>{messages.bookSourceLanguage}</Label>
            <SearchableSelect
              value={normalizeLanguageCode(
                values.sourceLanguage || values.originalLanguage,
              )}
              options={options}
              filterOptions={filterOptions}
              disabled={disabled}
              placeholder={messages.bookLanguageSearch}
              searchPlaceholder={messages.bookLanguageSearch}
              emptyLabel={messages.bookLanguageEmpty}
              onChange={(code) =>
                onChange({
                  sourceLanguage: normalizeLanguageCode(code),
                })
              }
            />
            <p className="book-lang__hint">{messages.bookSourceLanguageHint}</p>
          </div>
          <div className="book-lang__field">
            <Label>{messages.bookContentLanguage}</Label>
            <SearchableSelect
              value={normalizeLanguageCode(
                values.contentLanguage || DEFAULT_LANGUAGE_CODE,
              )}
              options={options}
              filterOptions={filterOptions}
              disabled={disabled}
              placeholder={messages.bookLanguageSearch}
              searchPlaceholder={messages.bookLanguageSearch}
              emptyLabel={messages.bookLanguageEmpty}
              onChange={(code) =>
                onChange({
                  contentLanguage: normalizeLanguageCode(code),
                })
              }
            />
            <p className="book-lang__hint">{messages.bookContentLanguageHint}</p>
          </div>
        </div>
      ) : null}

      <div className="book-lang__field">
        <Label htmlFor="book-lang-translators">{messages.bookTranslator}</Label>
        <NamePicker
          id="book-lang-translators"
          source="people"
          personKind="translator"
          multiple
          value={values.translator}
          disabled={disabled}
          placeholder="جستجو در مترجمان یا افزودن…"
          onChange={(translator) => onChange({ translator })}
        />
      </div>
      <TranslatorRatings
        translatorNames={values.translator}
        people={translatorPeople}
        messages={messages}
        disabled={disabled}
        onPersonRated={onTranslatorRated}
      />
    </div>
  );
}
