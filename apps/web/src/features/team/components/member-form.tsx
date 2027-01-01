import {
  Button,
  Checkbox,
  Field,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
  Switch
} from "@szum-tech/design-system";
import type { AgentCatalog } from "@szumworks/shared/schemas/agent-catalog";
import type { Project } from "@szumworks/shared/schemas/project";
import type { Limits, MemberInput, Template, TemplateInput } from "@szumworks/shared/schemas/team";
import { MemberRole } from "@szumworks/shared/types/team";
import { catalogFor } from "@szumworks/shared/utils/agent-catalog";
import { resolveMember, templateFrom } from "@szumworks/shared/utils/member";
import * as React from "react";
import { Controller, useForm, useFormState, useWatch } from "react-hook-form";
import { useTranslation } from "react-i18next";

import { SaveError } from "~/components/ui/save-error";
import { SelectField } from "~/components/ui/select-field";

import { memberResolver } from "../schemas/member-resolver";
import { SettingsFields } from "./settings-fields";

const NO_TEMPLATE = "none";

type MemberFormProps = {
  initial: MemberInput;
  project: Project;
  templates: Array<Template>;
  catalog: AgentCatalog;
  limits: Limits;
  submitLabel: string;
  /** Rejects when saving failed, and the form shows why. */
  onSubmit(input: MemberInput): Promise<unknown>;
  /** Offered for an existing member; gets the form as it is, saved or not. */
  onSaveAsTemplate?(input: MemberInput, template: TemplateInput): Promise<unknown>;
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
  const { t } = useTranslation(["team", "common"]);
  const { control, handleSubmit, setError, trigger } = useForm<MemberInput>({
    defaultValues: initial,
    resolver: memberResolver(limits, templates)
  });
  const { errors, isSubmitted, isSubmitting } = useFormState({ control });
  const [templateId, overrides, scope] = useWatch({ control, name: ["templateId", "overrides", "scope"] });
  const id = React.useId();
  const template = templates.find((item) => item.id === templateId)?.settings ?? null;
  const inherited = resolveMember(limits, template, {});
  const { settings } = resolveMember(limits, template, overrides);
  const paths = scope.kind === "modules" ? scope.paths : [];

  async function run(action: () => Promise<unknown>): Promise<void> {
    try {
      await action();
    } catch (error) {
      setError("root.server", { message: error instanceof Error ? error.message : String(error) });
    }
  }

  return (
    <form
      className="flex flex-col gap-6"
      noValidate
      onSubmit={(event) => void handleSubmit((input) => run(() => onSubmit(input)))(event)}
    >
      <Controller
        control={control}
        name="templateId"
        render={({ field }) => (
          <SelectField
            label={t("template")}
            onValueChange={(value) => {
              field.onChange(value === NO_TEMPLATE ? null : value);
              /** What is missing depends on what the template brings. */
              if (isSubmitted) void trigger();
            }}
            options={[
              { label: t("noTemplate"), value: NO_TEMPLATE },
              ...templates.map((item) => ({ label: item.settings.name, value: item.id }))
            ]}
            value={field.value ?? NO_TEMPLATE}
          />
        )}
      />

      <Controller
        control={control}
        name="overrides"
        render={({ field }) => (
          <SettingsFields
            catalog={catalogFor(catalog, project.id)}
            inherited={inherited}
            onChange={field.onChange}
            overrides={field.value}
          />
        )}
      />

      <Controller
        control={control}
        name="scope"
        render={({ field }) => (
          <FieldSet>
            <FieldLegend>{t("scope")}</FieldLegend>
            <Field orientation="horizontal">
              <Switch
                checked={field.value.kind === "project"}
                id={`${id}-project`}
                onCheckedChange={(whole) =>
                  field.onChange(whole ? { kind: "project" } : { kind: "modules", paths: [] })
                }
              />
              <FieldLabel htmlFor={`${id}-project`}>{t("wholeProject")}</FieldLabel>
            </Field>
            {field.value.kind === "modules"
              ? [
                  ...project.modules,
                  ...paths
                    .filter((path) => !project.modules.some((module) => module.path === path))
                    .map((path) => ({ name: t("goneModule", { path }), path }))
                ].map((module) => (
                  <Field key={module.path} orientation="horizontal">
                    <Checkbox
                      checked={paths.includes(module.path)}
                      id={`${id}-${module.path}`}
                      onCheckedChange={(checked) => {
                        const others = paths.filter((path) => path !== module.path);
                        field.onChange({
                          kind: "modules",
                          paths: checked === true ? [...others, module.path] : others
                        });
                      }}
                    />
                    <FieldLabel htmlFor={`${id}-${module.path}`}>{module.name}</FieldLabel>
                  </Field>
                ))
              : null}
          </FieldSet>
        )}
      />

      <FieldGroup>
        <Controller
          control={control}
          name="enabled"
          render={({ field }) => (
            <Field orientation="horizontal">
              <Switch checked={field.value} id={`${id}-enabled`} onCheckedChange={field.onChange} />
              <FieldLabel htmlFor={`${id}-enabled`}>{t("enabled")}</FieldLabel>
            </Field>
          )}
        />
        {settings.role === MemberRole.DEVELOPER ? (
          <Controller
            control={control}
            name="isDefault"
            render={({ field }) => (
              <Field orientation="horizontal">
                <Switch checked={field.value} id={`${id}-default`} onCheckedChange={field.onChange} />
                <FieldLabel htmlFor={`${id}-default`}>{t("defaultDeveloper")}</FieldLabel>
              </Field>
            )}
          />
        ) : null}
      </FieldGroup>

      <SaveError
        messages={[errors.overrides?.message, errors.scope?.message, errors.root?.server?.message]}
        title={t("common:notSaved")}
      />

      <div className="flex flex-wrap gap-4">
        <Button loading={isSubmitting} type="submit">
          {submitLabel}
        </Button>
        {onSaveAsTemplate ? (
          <Button
            disabled={isSubmitting}
            onClick={() =>
              void handleSubmit((input) =>
                run(() => onSaveAsTemplate(input, templateFrom(resolveMember(limits, template, input.overrides))))
              )()
            }
            type="button"
            variant="outline"
          >
            {t("saveAsTemplate")}
          </Button>
        ) : null}
      </div>
    </form>
  );
}
