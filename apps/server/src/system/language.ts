import {
  DEFAULT_LANGUAGE,
  getLanguage,
  Language,
  type LanguageSetting,
  LanguageSettingSchema
} from "@szumworks/shared/i18n/language";
import { categorizeServiceError, type Result } from "@szumworks/shared/lib/service-error";
import { eq } from "drizzle-orm";
import i18next from "i18next";
import { z } from "zod";

import type { AppDatabase } from "#db/client";
import { settings } from "#db/schema";

const CHOICE_KEY = "language";
const BROWSER_KEY = "browserLanguage";

const BrowserLanguageSchema = z.enum(Language);

export type LanguageStore = ReturnType<typeof createLanguageStore>;

/**
 * The language of every text the server writes: the user's choice or, without one, the browser's. Both are
 * kept in the database, because checks write tasks before any page is open.
 */
export function createLanguageStore({ orm }: AppDatabase) {
  let isChosen = false;

  function read(key: string): unknown {
    return orm.select().from(settings).where(eq(settings.key, key)).get()?.value;
  }

  function write(key: string, value: unknown): void {
    const updatedAt = new Date();
    orm
      .insert(settings)
      .values({ key, updatedAt, value })
      .onConflictDoUpdate({ set: { updatedAt, value }, target: settings.key })
      .run();
  }

  function apply(choice: Language | null): void {
    isChosen = choice !== null;
    const browser = BrowserLanguageSchema.safeParse(read(BROWSER_KEY)).data;
    void i18next.changeLanguage(choice ?? browser ?? DEFAULT_LANGUAGE);
  }

  return {
    /** Takes over the browser's language, unless the user has chosen one. */
    follow(language: Language): Result<null> {
      if (isChosen || language === getLanguage()) return [null, null];
      try {
        write(BROWSER_KEY, language);
        void i18next.changeLanguage(language);
        return [null, null];
      } catch (error) {
        return [categorizeServiceError(error, "Save browser language"), null];
      }
    },

    /** Reads the stored choice and applies it; an unreadable value counts as no choice. */
    load(): Result<LanguageSetting> {
      try {
        const value = LanguageSettingSchema.safeParse(read(CHOICE_KEY)).data ?? { language: null };
        apply(value.language);
        return [null, value];
      } catch (error) {
        return [categorizeServiceError(error, "Read language"), null];
      }
    },

    save(value: LanguageSetting): Result<LanguageSetting> {
      try {
        write(CHOICE_KEY, value);
        apply(value.language);
        return [null, value];
      } catch (error) {
        return [categorizeServiceError(error, "Save language"), null];
      }
    }
  };
}
