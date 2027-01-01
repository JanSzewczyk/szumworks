import { getLanguage, Language } from "@szumworks/shared";

import { en } from "./en.ts";
import { pl, type UiMessages } from "./pl.ts";

const MESSAGES: Record<Language, UiMessages> = { [Language.EN]: en, [Language.PL]: pl };

/**
 * The page's texts in the current language. The language is set once before the first render and a
 * change reloads the page, so call this where a text is used, never in a module-level constant.
 */
export function ui(): UiMessages {
  return MESSAGES[getLanguage()];
}
