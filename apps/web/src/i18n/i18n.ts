import { I18N_OPTIONS, sharedResources } from "@szumworks/shared";
import i18next from "i18next";
import { initReactI18next } from "react-i18next";

import { webResources } from "./resources.ts";

await i18next.use(initReactI18next).init({
  ...I18N_OPTIONS,
  lng: I18N_OPTIONS.fallbackLng,
  resources: {
    en: { ...sharedResources.en, ...webResources.en },
    pl: { ...sharedResources.pl, ...webResources.pl }
  }
});
