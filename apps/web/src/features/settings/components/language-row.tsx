import { toast } from "@szum-tech/design-system";
import { LANGUAGE_NAMES, Language } from "@szumworks/shared/i18n/language";
import { useMutation } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { unwrap } from "~/api/queries";
import { SelectField } from "~/components/ui/select-field";
import { saveLanguageSetting } from "~/lib/language-api";

/** Stands for no choice, because an option needs a value. */
const AUTOMATIC = "automatic";

export function LanguageRow({ choice }: { choice: Language | null }) {
  const { t } = useTranslation("settings");
  // react-doctor-disable-next-line react-doctor/query-mutation-missing-invalidation -- the page reloads, which drops the cache
  const save = useMutation({
    mutationFn: (language: Language | null) => unwrap(saveLanguageSetting({ language })),
    onError: (error) => toast.error(error.message),
    /** Every text on the page, and what the server wrote into it, comes back in the new language. */
    onSuccess: () => window.location.reload()
  });

  return (
    <SelectField
      description={t("language.hint")}
      disabled={save.isPending || save.isSuccess}
      label={t("language.label")}
      onValueChange={(value) => save.mutate(Object.values(Language).find((language) => language === value) ?? null)}
      options={[
        { label: t("language.automatic"), value: AUTOMATIC },
        ...Object.values(Language).map((value) => ({ label: LANGUAGE_NAMES[value], value }))
      ]}
      row
      value={choice ?? AUTOMATIC}
    />
  );
}
