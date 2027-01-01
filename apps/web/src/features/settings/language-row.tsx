import { toast } from "@szum-tech/design-system";
import { getLanguage, LANGUAGE_NAMES, Language } from "@szumworks/shared";
import { useMutation } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";

import { saveLanguageSetting } from "~/api/language.ts";
import { unwrap } from "~/api/queries.ts";
import { SelectField } from "~/components/select-field.tsx";

export function LanguageRow() {
  const { t } = useTranslation("settings");
  // react-doctor-disable-next-line react-doctor/query-mutation-missing-invalidation -- the page reloads, which drops the cache
  const save = useMutation({
    mutationFn: (language: Language) => unwrap(saveLanguageSetting({ language })),
    onError: (error) => toast.error(error.message),
    /** Every text on the page, and what the server wrote into it, comes back in the new language. */
    onSuccess: () => window.location.reload()
  });

  return (
    <SelectField
      description={t("language.hint")}
      disabled={save.isPending || save.isSuccess}
      label={t("language.label")}
      onValueChange={(value) => save.mutate(value as Language)}
      options={Object.values(Language).map((value) => ({ label: LANGUAGE_NAMES[value], value }))}
      row
      value={getLanguage()}
    />
  );
}
