import { LANGUAGE_NAMES, Language } from "@szumworks/shared/i18n/language";
import { useTranslation } from "react-i18next";
import { SelectField } from "~/components/ui/select-field";
import { useSaveLanguage } from "../mutations/use-save-language";

/** Stands for no choice, because an option needs a value. */
const AUTOMATIC = "automatic";

export function LanguageRow({ choice }: { choice: Language | null }) {
  const { t } = useTranslation("settings");
  const save = useSaveLanguage();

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
