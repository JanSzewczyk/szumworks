import type { LanguageSetting } from "@szumworks/shared/i18n/language";
import { useSuspenseQuery } from "@tanstack/react-query";
import { languageQueryOptions } from "../api/query-options";

export function useLanguageSetting(): LanguageSetting {
  return useSuspenseQuery(languageQueryOptions()).data;
}
