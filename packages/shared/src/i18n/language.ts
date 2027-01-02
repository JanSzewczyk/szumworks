import i18next from "i18next";
import { z } from "zod";

export const Language = {
  EN: "en",
  PL: "pl"
} as const;

export type Language = (typeof Language)[keyof typeof Language];

/** Used when the browser asks for no language the app has. */
export const DEFAULT_LANGUAGE: Language = Language.PL;

/** Each language's name in that language, so it can be found whatever the current one is. */
export const LANGUAGE_NAMES: Record<Language, string> = { en: "English", pl: "Polski" };

/** `null`: the user has not chosen, so the browser's language applies. */
export const LanguageSettingSchema = z.strictObject({ language: z.enum(Language).nullable() });

export type LanguageSetting = z.infer<typeof LanguageSettingSchema>;

const LOCALES: Record<Language, string> = { en: "en-GB", pl: "pl-PL" };

/** The language the texts are written in now: one for the whole process, as the app serves one person. */
export function getLanguage(): Language {
  return Object.values(Language).find((language) => language === i18next.resolvedLanguage) ?? DEFAULT_LANGUAGE;
}

/** "A, B and C", the way the language joins names. */
export function formatList(items: ReadonlyArray<string>): string {
  return new Intl.ListFormat(LOCALES[getLanguage()], { type: "conjunction" }).format(items);
}

export function formatClockTime(value: string): string {
  return new Intl.DateTimeFormat(LOCALES[getLanguage()], { hour: "2-digit", minute: "2-digit" }).format(
    new Date(value)
  );
}

export function formatDateTime(value: string, dateStyle: "short" | "medium"): string {
  return new Intl.DateTimeFormat(LOCALES[getLanguage()], { dateStyle, timeStyle: "short" }).format(new Date(value));
}

/** "5 Oct", for the label of a week. */
export function formatShortDay(value: string): string {
  return new Intl.DateTimeFormat(LOCALES[getLanguage()], { day: "numeric", month: "short" }).format(new Date(value));
}

/** A day without the time: "today", or the date, with the year only when it is not this one. */
export function formatDay(value: string, now = new Date()): string {
  const date = new Date(value);
  if (date.toDateString() === now.toDateString()) {
    return new Intl.RelativeTimeFormat(LOCALES[getLanguage()], { numeric: "auto" }).format(0, "day");
  }
  const year = date.getFullYear() === now.getFullYear() ? undefined : "numeric";
  return new Intl.DateTimeFormat(LOCALES[getLanguage()], { day: "numeric", month: "short", year }).format(date);
}
