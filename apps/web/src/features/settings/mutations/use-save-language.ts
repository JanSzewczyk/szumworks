import { toast } from "@szum-tech/design-system";
import type { Language } from "@szumworks/shared/i18n/language";
import { useMutation } from "@tanstack/react-query";
import { saveLanguageSetting } from "~/lib/language-api";
import { unwrap } from "~/lib/query-client";

export function useSaveLanguage() {
  // react-doctor-disable-next-line react-doctor/query-mutation-missing-invalidation -- the page reloads, which drops the cache
  return useMutation({
    mutationFn: (language: Language | null) => unwrap(saveLanguageSetting({ language })),
    onError: (error) => toast.error(error.message),
    /** Every text on the page, and what the server wrote into it, comes back in the new language. */
    onSuccess: () => window.location.reload()
  });
}
