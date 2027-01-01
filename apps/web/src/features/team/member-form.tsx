import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  Checkbox,
  Field,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
  Switch
} from "@szum-tech/design-system";
import {
  type AgentCatalog,
  catalogFor,
  type Limits,
  type MemberInput,
  MemberRole,
  type Project,
  resolveMember,
  settingsProblems,
  type Template,
  type TemplateInput,
  templateFrom
} from "@szumworks/shared";
import { CircleAlertIcon } from "lucide-react";
import * as React from "react";

import { SelectField } from "~/components/select-field.tsx";

import { SettingsFields } from "./settings-fields.tsx";

const NO_TEMPLATE = "none";

type MemberFormProps = {
  initial: MemberInput;
  project: Project;
  templates: Array<Template>;
  catalog: AgentCatalog;
  limits: Limits;
  submitLabel: string;
  /** Returns the message to show when saving failed. */
  onSubmit(input: MemberInput): Promise<string | null>;
  /** Offered for an existing member; gets the form as it is, saved or not. */
  onSaveAsTemplate?(input: MemberInput, template: TemplateInput): Promise<string | null>;
};

export function MemberForm({
  initial,
  project,
  templates,
  catalog,
  limits,
  submitLabel,
  onSubmit,
  onSaveAsTemplate
}: MemberFormProps) {
  const [input, setInput] = React.useState(initial);
  const [errors, setErrors] = React.useState<Array<string>>([]);
  const [saving, setSaving] = React.useState(false);
  const id = React.useId();
  const template = templates.find((item) => item.id === input.templateId)?.settings ?? null;
  const inherited = resolveMember(limits, template, {});
  const resolved = resolveMember(limits, template, input.overrides);
  const { settings } = resolved;
  const paths = input.scope.kind === "modules" ? input.scope.paths : [];

  function change(changes: Partial<MemberInput>): void {
    setInput((current) => ({ ...current, ...changes }));
  }

  async function run(action: () => Promise<string | null>): Promise<void> {
    const problems = [
      ...settingsProblems(settings),
      ...(input.scope.kind === "modules" && paths.length === 0 ? ["Wybierz moduł"] : [])
    ];
    setErrors(problems);
    if (problems.length > 0) return;
    setSaving(true);
    const message = await action();
    setSaving(false);
    if (message) setErrors([message]);
  }

  return (
    <form
      className="flex flex-col gap-6"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void run(() => onSubmit(input));
      }}
    >
      <SelectField
        label="Wzorzec"
        onValueChange={(value) => change({ templateId: value === NO_TEMPLATE ? null : value })}
        options={[
          { value: NO_TEMPLATE, label: "Bez wzorca" },
          ...templates.map((item) => ({ value: item.id, label: item.settings.name }))
        ]}
        value={input.templateId ?? NO_TEMPLATE}
      />

      <SettingsFields
        catalog={catalogFor(catalog, project.id)}
        inherited={inherited}
        onChange={(overrides) => change({ overrides })}
        overrides={input.overrides}
      />

      <FieldSet>
        <FieldLegend>Zakres</FieldLegend>
        <Field orientation="horizontal">
          <Switch
            checked={input.scope.kind === "project"}
            id={`${id}-project`}
            onCheckedChange={(whole) => change({ scope: whole ? { kind: "project" } : { kind: "modules", paths: [] } })}
          />
          <FieldLabel htmlFor={`${id}-project`}>Cały projekt</FieldLabel>
        </Field>
        {input.scope.kind === "modules"
          ? [
              ...project.modules,
              ...paths
                .filter((path) => !project.modules.some((module) => module.path === path))
                .map((path) => ({ path, name: `${path} (nie ma go już w projekcie)` }))
            ].map((module) => (
              <Field key={module.path} orientation="horizontal">
                <Checkbox
                  checked={paths.includes(module.path)}
                  id={`${id}-${module.path}`}
                  onCheckedChange={(checked) => {
                    const others = paths.filter((path) => path !== module.path);
                    change({
                      scope: { kind: "modules", paths: checked === true ? [...others, module.path] : others }
                    });
                  }}
                />
                <FieldLabel htmlFor={`${id}-${module.path}`}>{module.name}</FieldLabel>
              </Field>
            ))
          : null}
      </FieldSet>

      <FieldGroup>
        <Field orientation="horizontal">
          <Switch checked={input.enabled} id={`${id}-enabled`} onCheckedChange={(enabled) => change({ enabled })} />
          <FieldLabel htmlFor={`${id}-enabled`}>Włączony</FieldLabel>
        </Field>
        {settings.role === MemberRole.DEVELOPER ? (
          <Field orientation="horizontal">
            <Switch
              checked={input.isDefault}
              id={`${id}-default`}
              onCheckedChange={(isDefault) => change({ isDefault })}
            />
            <FieldLabel htmlFor={`${id}-default`}>Domyślny programista w swoim zakresie</FieldLabel>
          </Field>
        ) : null}
      </FieldGroup>

      {errors.length > 0 ? (
        <Alert variant="destructive">
          <CircleAlertIcon />
          <AlertTitle>Nie zapisano</AlertTitle>
          <AlertDescription>
            <ul>
              {errors.map((error) => (
                <li key={error}>{error}</li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
      ) : null}

      <div className="flex flex-wrap gap-4">
        <Button loading={saving} type="submit">
          {submitLabel}
        </Button>
        {onSaveAsTemplate ? (
          <Button
            disabled={saving}
            onClick={() => void run(() => onSaveAsTemplate(input, templateFrom(resolved)))}
            type="button"
            variant="outline"
          >
            Zapisz jako wzorzec
          </Button>
        ) : null}
      </div>
    </form>
  );
}
