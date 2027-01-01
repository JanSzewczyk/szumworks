import { Card, CardContent, CardDescription, CardHeader, CardTitle, toast } from "@szum-tech/design-system";
import { getLanguage, LANGUAGE_NAMES, Language } from "@szumworks/shared";
import * as React from "react";

import { saveLanguageSetting } from "~/api/language.ts";
import { SelectField } from "~/components/select-field.tsx";
import { ui } from "~/i18n/index.ts";

export function LanguageCard() {
  const [saving, setSaving] = React.useState(false);
  const text = ui().settings.language;

  async function change(language: Language): Promise<void> {
    setSaving(true);
    const [error] = await saveLanguageSetting({ language });
    if (error) {
      setSaving(false);
      toast.error(error.message);
      return;
    }
    /** Every text on the page, and what the server wrote into it, comes back in the new language. */
    window.location.reload();
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{text.title}</CardTitle>
        <CardDescription>{text.hint}</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="max-w-xs">
          <SelectField
            disabled={saving}
            label={text.label}
            onValueChange={(value) => void change(value as Language)}
            options={Object.values(Language).map((value) => ({ label: LANGUAGE_NAMES[value], value }))}
            value={getLanguage()}
          />
        </div>
      </CardContent>
    </Card>
  );
}
