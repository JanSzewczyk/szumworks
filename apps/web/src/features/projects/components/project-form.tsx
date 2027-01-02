import { Button, Field, FieldLabel, Switch } from "@szum-tech/design-system";
import type { Profile } from "@szumworks/shared/schemas/profile";
import type { ProjectInput } from "@szumworks/shared/schemas/project";
import * as React from "react";
import { Controller, useForm, useFormState } from "react-hook-form";
import { useTranslation } from "react-i18next";

import { SaveError } from "~/components/ui/save-error";
import { type ProjectValues, projectResolver, toValues } from "../schemas/project-form-values";
import { LineFields } from "./line-fields";
import { ModuleListFields } from "./module-list-fields";
import { RepositoryFields } from "./repository-fields";

type ProjectFormProps = {
  initial: ProjectInput;
  profiles: Array<Profile>;
  submitLabel: string;
  /** Rejects when saving failed, and the form shows why. */
  onSubmit(input: ProjectInput): Promise<unknown>;
};

export function ProjectForm({ initial, profiles, submitLabel, onSubmit }: ProjectFormProps) {
  const { t } = useTranslation(["projects", "common"]);
  const { control, handleSubmit, setError, trigger } = useForm<ProjectValues, unknown, ProjectInput>({
    defaultValues: toValues(initial),
    resolver: projectResolver
  });
  const { errors, isSubmitting } = useFormState({ control });
  const enabledId = React.useId();

  async function submit(input: ProjectInput): Promise<void> {
    try {
      await onSubmit(input);
    } catch (error) {
      setError("root.server", { message: error instanceof Error ? error.message : String(error) });
    }
  }

  return (
    <form
      className="flex max-w-2xl flex-col gap-6"
      noValidate
      /** An error of the module list is not one field's, so editing a field would leave it there. */
      onChange={() => (errors.modules?.root ? void trigger("modules") : undefined)}
      onSubmit={(event) => void handleSubmit(submit)(event)}
    >
      <RepositoryFields control={control} />

      <section className="flex flex-col gap-4">
        <h2 className="text-heading-h3">{t("common:modules")}</h2>
        <ModuleListFields control={control} profiles={profiles} />
      </section>

      <Controller
        control={control}
        name="lines"
        render={({ field }) => (
          <section className="flex flex-col gap-4">
            <h2 className="text-heading-h3">{t("lines.title")}</h2>
            <LineFields lines={field.value} onChange={field.onChange} />
          </section>
        )}
      />

      <Controller
        control={control}
        name="enabled"
        render={({ field }) => (
          <Field orientation="horizontal">
            <Switch checked={field.value} id={enabledId} onCheckedChange={field.onChange} />
            <FieldLabel htmlFor={enabledId}>{t("form.enabled")}</FieldLabel>
          </Field>
        )}
      />

      <SaveError messages={[errors.root?.server?.message]} title={t("common:notSaved")} />

      <Button className="self-start" loading={isSubmitting} type="submit">
        {submitLabel}
      </Button>
    </form>
  );
}
