import { DEFAULT_LANGUAGE, Language } from "@szumworks/shared/i18n/language";
import type { InitOptions } from "i18next";

/** What the server and the page set up the same way; each calls `i18next.init` with its own resources. */
export const I18N_OPTIONS = {
  /** The same as in `@types/i18next.d.ts`. Keys still name their namespace, so a text is found by searching for it. */
  defaultNS: "errors",
  fallbackLng: DEFAULT_LANGUAGE,
  /** The texts are bundled, so they are ready as soon as `init` returns. */
  initAsync: false,
  /** React escapes what it renders; the server writes plain text, where escaping would spoil it. */
  interpolation: { escapeValue: false },
  supportedLngs: Object.values(Language)
} satisfies InitOptions;
