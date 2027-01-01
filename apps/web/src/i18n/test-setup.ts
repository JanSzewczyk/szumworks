import "./i18n";

import { DEFAULT_LANGUAGE } from "@szumworks/shared/i18n/language";
import i18next from "i18next";

/** Node has a `navigator` too, so the language would depend on the machine. */
await i18next.changeLanguage(DEFAULT_LANGUAGE);
