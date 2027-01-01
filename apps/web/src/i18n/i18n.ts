import { I18N_OPTIONS } from "@szumworks/shared/i18n/config";
import { sharedResources } from "@szumworks/shared/i18n/resources";
import i18next from "i18next";
import LanguageDetector from "i18next-browser-languagedetector";
import { initReactI18next } from "react-i18next";

import { webResources } from "./resources";

/** Holds the user's choice only, for when the server does not answer. */
export const CHOICE_STORAGE_KEY = "szumworks.language";

await i18next
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    ...I18N_OPTIONS,
    detection: {
      /** A detected language is not stored: it would win over a later change in the browser. */
      caches: [],
      lookupLocalStorage: CHOICE_STORAGE_KEY,
      order: ["localStorage", "navigator"]
    },
    resources: {
      en: { ...sharedResources.en, ...webResources.en },
      pl: { ...sharedResources.pl, ...webResources.pl }
    }
  });
