import "./i18n.ts";

import { DEFAULT_LANGUAGE } from "@szumworks/shared";
import i18next from "i18next";

/** Node has a `navigator` too, so the language would depend on the machine. */
await i18next.changeLanguage(DEFAULT_LANGUAGE);
