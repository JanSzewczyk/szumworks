import { LanguageSettingSchema } from "@szumworks/shared";
import i18next from "i18next";

import { getLanguageSetting } from "~/api/language.ts";

const STORAGE_KEY = "szumworks.language";
const TIMEOUT_MS = 3000;

/** The last language the server reported, for when it does not answer now. */
function remembered() {
  try {
    return LanguageSettingSchema.safeParse({ language: localStorage.getItem(STORAGE_KEY) }).data;
  } catch {
    return undefined;
  }
}

function remember(language: string): void {
  try {
    localStorage.setItem(STORAGE_KEY, language);
  } catch {
    /** Storage can be blocked; only the offline fallback is lost. */
  }
}

/** Sets the language before anything renders. */
export async function loadLanguage(): Promise<void> {
  const [error, stored] = await getLanguageSetting(AbortSignal.timeout(TIMEOUT_MS));
  const setting = error ? remembered() : stored;
  if (setting) {
    await i18next.changeLanguage(setting.language);
    remember(setting.language);
    document.documentElement.lang = setting.language;
  }
}
