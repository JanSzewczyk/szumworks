import { Card, CardContent, CardDescription, CardHeader, CardTitle, toast } from "@szum-tech/design-system";
import { getLanguage, LANGUAGE_NAMES, Language } from "@szumworks/shared";
import { useMutation } from "@tanstack/react-query";

import { saveLanguageSetting } from "~/api/language.ts";
import { unwrap } from "~/api/queries.ts";
import { SelectField } from "~/components/select-field.tsx";
import { ui } from "~/i18n/index.ts";

export function LanguageCard() {
  const text = ui().settings.language;
  // react-doctor-disable-next-line react-doctor/query-mutation-missing-invalidation -- the page reloads, which drops the cache
  const save = useMutation({
    mutationFn: (language: Language) => unwrap(saveLanguageSetting({ language })),
    onError: (error) => toast.error(error.message),
    /** Every text on the page, and what the server wrote into it, comes back in the new language. */
    onSuccess: () => window.location.reload()
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>{text.title}</CardTitle>
        <CardDescription>{text.hint}</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="max-w-xs">
          <SelectField
            disabled={save.isPending || save.isSuccess}
            label={text.label}
            onValueChange={(value) => save.mutate(value as Language)}
            options={Object.values(Language).map((value) => ({ label: LANGUAGE_NAMES[value], value }))}
            value={getLanguage()}
          />
        </div>
      </CardContent>
    </Card>
  );
}
