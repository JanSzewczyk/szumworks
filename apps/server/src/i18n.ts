import { I18N_OPTIONS } from "@szumworks/shared/i18n/config";
import { sharedResources } from "@szumworks/shared/i18n/resources";
import i18next from "i18next";

/** Import this before anything that writes a text. The language is set once the database is open. */
await i18next.init({ ...I18N_OPTIONS, lng: I18N_OPTIONS.fallbackLng, resources: sharedResources });
