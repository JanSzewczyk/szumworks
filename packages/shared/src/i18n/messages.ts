import { en } from "./en.ts";
import { getLanguage, Language } from "./language.ts";
import { type Messages, pl } from "./pl.ts";

const MESSAGES: Record<Language, Messages> = { [Language.EN]: en, [Language.PL]: pl };

/** The texts in the current language. */
export function messages(): Messages {
  return MESSAGES[getLanguage()];
}
