import { brand, type AppLocale } from "@/lib/brand";
import { en } from "./en";
import { fa } from "./fa";

const dictionaries = { fa, en } as const;

export type Messages = typeof fa;

export function getMessages(locale: AppLocale = brand.DEFAULT_LOCALE): Messages {
  return dictionaries[locale] ?? dictionaries.fa;
}

export function t(locale: AppLocale = brand.DEFAULT_LOCALE): Messages {
  return getMessages(locale);
}
