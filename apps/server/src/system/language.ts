import {
  categorizeServiceError,
  DEFAULT_LANGUAGE,
  type LanguageSetting,
  LanguageSettingSchema,
  type Result,
  setLanguage
} from "@szumworks/shared";
import { eq } from "drizzle-orm";

import type { AppDatabase } from "../db/client.ts";
import { settings } from "../db/schema.ts";

const LANGUAGE_KEY = "language";

export type LanguageStore = ReturnType<typeof createLanguageStore>;

/** The chosen language, kept in the database and applied to every text the server writes. */
export function createLanguageStore({ orm }: AppDatabase) {
  return {
    /** Reads the stored choice and applies it; an unreadable value leaves the default. */
    load(): Result<LanguageSetting> {
      try {
        const row = orm.select().from(settings).where(eq(settings.key, LANGUAGE_KEY)).get();
        const parsed = LanguageSettingSchema.safeParse(row?.value);
        const value = parsed.success ? parsed.data : { language: DEFAULT_LANGUAGE };
        setLanguage(value.language);
        return [null, value];
      } catch (error) {
        return [categorizeServiceError(error, "Read language"), null];
      }
    },

    save(value: LanguageSetting): Result<LanguageSetting> {
      try {
        const updatedAt = new Date();
        orm
          .insert(settings)
          .values({ key: LANGUAGE_KEY, updatedAt, value })
          .onConflictDoUpdate({ set: { updatedAt, value }, target: settings.key })
          .run();
        setLanguage(value.language);
        return [null, value];
      } catch (error) {
        return [categorizeServiceError(error, "Save language"), null];
      }
    }
  };
}
