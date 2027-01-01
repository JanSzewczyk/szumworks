import { getLanguage, type Language } from "@szumworks/shared/i18n/language";
import i18next from "i18next";

import { getLanguageSetting } from "~/lib/language-api";

import { CHOICE_STORAGE_KEY } from "./i18n";

const TIMEOUT_MS = 3000;

function remember(choice: Language | null): void {
  try {
    if (choice) localStorage.setItem(CHOICE_STORAGE_KEY, choice);
    else localStorage.removeItem(CHOICE_STORAGE_KEY);
  } catch {
    /** Storage can be blocked; only the offline fallback is lost. */
  }
}

/** Sets the language before anything renders: the user's choice or, without one, the browser's. */
export async function loadLanguage(): Promise<void> {
  const [error, setting] = await getLanguageSetting(AbortSignal.timeout(TIMEOUT_MS));
  if (!error) {
    remember(setting.language);
    /** Without a language i18next detects it again. */
    await i18next.changeLanguage(setting.language ?? undefined);
  }
  document.documentElement.lang = getLanguage();
}
