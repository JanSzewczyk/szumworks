import { Alert, AlertDescription, AlertTitle, Button, toast } from "@szum-tech/design-system";
import {
  type AgentCatalog,
  catalogFor,
  type Limits,
  type MemberOverrides,
  resolveMember,
  type Template,
  TemplateInputSchema
} from "@szumworks/shared";
import { useNavigate } from "@tanstack/react-router";
import { CircleAlertIcon } from "lucide-react";
import * as React from "react";

import { createTemplate, removeTemplate, updateTemplate } from "~/api/team.ts";
import { ConfirmButton } from "~/components/confirm-button.tsx";
import { ui } from "~/i18n/index.ts";

import { SettingsFields } from "./settings-fields.tsx";

type TemplatePageProps = {
  /** `null` while a new one is being written. */
  template: Template | null;
  catalog: AgentCatalog;
  limits: Limits;
};

export function TemplatePage({ template, catalog, limits }: TemplatePageProps) {
  const navigate = useNavigate();
  const [overrides, setOverrides] = React.useState<MemberOverrides>(template?.settings ?? { role: "developer" });
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  const text = ui().team;

  async function save(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    const parsed = TemplateInputSchema.safeParse(overrides);
    if (!parsed.success) {
      setError(text.invalidTemplate);
      return;
    }
    setSaving(true);
    const [saveError] = template ? await updateTemplate(template.id, parsed.data) : await createTemplate(parsed.data);
    setSaving(false);
    if (saveError) setError(saveError.message);
    else {
      toast.success(text.templateSaved);
      await navigate({ to: "/zespol" });
    }
  }

  async function remove(id: string): Promise<void> {
    const [removeError] = await removeTemplate(id);
    if (removeError) setError(removeError.message);
    else await navigate({ to: "/zespol" });
  }

  return (
    <>
      <h1 className="text-heading-h1">{template ? text.templateTitle(template.settings.name) : text.newTemplate}</h1>
      {template && template.usedIn.length > 0 ? (
        <p className="text-mute">{text.templateChange([...new Set(template.usedIn)].join(", "))}</p>
      ) : null}
      <form className="flex flex-col gap-6" noValidate onSubmit={(event) => void save(event)}>
        <SettingsFields
          catalog={catalogFor(catalog, null)}
          inherited={resolveMember(limits, null, {})}
          onChange={setOverrides}
          overrides={overrides}
        />
        {error ? (
          <Alert variant="destructive">
            <CircleAlertIcon />
            <AlertTitle>{ui().common.failed}</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}
        <Button className="self-start" loading={saving} type="submit">
          {text.saveTemplate}
        </Button>
      </form>
      {template && template.usedIn.length === 0 ? (
        <ConfirmButton
          description={text.templateUnused}
          label={text.removeTemplate}
          onConfirm={() => void remove(template.id)}
          title={text.removeTemplateTitle(template.settings.name)}
        />
      ) : null}
    </>
  );
}
