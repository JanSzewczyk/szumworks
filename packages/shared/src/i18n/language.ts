import { z } from "zod";

export const Language = {
  EN: "en",
  PL: "pl"
} as const;

export type Language = (typeof Language)[keyof typeof Language];

export const DEFAULT_LANGUAGE: Language = Language.PL;

/** Each language's name in that language, so it can be found whatever the current one is. */
export const LANGUAGE_NAMES: Record<Language, string> = { en: "English", pl: "Polski" };

export const LanguageSettingSchema = z.strictObject({ language: z.enum(Language) });

export type LanguageSetting = z.infer<typeof LanguageSettingSchema>;

const LOCALES: Record<Language, string> = { en: "en-GB", pl: "pl-PL" };

/**
 * One language for the whole process: the app serves one person. The server sets it from the database,
 * the page sets it once before it renders.
 */
let current: Language = DEFAULT_LANGUAGE;

export function getLanguage(): Language {
  return current;
}

export function setLanguage(language: Language): void {
  current = language;
}

export function formatClockTime(value: string): string {
  return new Intl.DateTimeFormat(LOCALES[current], { hour: "2-digit", minute: "2-digit" }).format(new Date(value));
}

export function formatDateTime(value: string, dateStyle: "short" | "medium"): string {
  return new Intl.DateTimeFormat(LOCALES[current], { dateStyle, timeStyle: "short" }).format(new Date(value));
}
