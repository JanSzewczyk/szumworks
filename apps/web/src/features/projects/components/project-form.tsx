import { Button, Field, FieldError, FieldGroup, FieldLabel, Switch } from "@szum-tech/design-system";
import type { Profile } from "@szumworks/shared/schemas/profile";
import type { ProjectInput } from "@szumworks/shared/schemas/project";
import { PlusIcon } from "lucide-react";
import * as React from "react";
import { Controller, useFieldArray, useForm, useFormState } from "react-hook-form";
import { useTranslation } from "react-i18next";

import { FormTextAreaField, FormTextField } from "~/components/ui/form-fields";
import { SaveError } from "~/components/ui/save-error";
import { emptyModule, type ProjectValues, projectResolver, toValues } from "../schemas/project-form-values";
import { LineFields } from "./line-fields";
import { ModuleFields } from "./module-fields";

type ProjectFormProps = {
  initial: ProjectInput;
  profiles: Array<Profile>;
  submitLabel: string;
  /** `outline` where the page already has a primary action. */
  submitVariant?: "default" | "outline";
  /** Rejects when saving failed, and the form shows why. */
  onSubmit(input: ProjectInput): Promise<unknown>;
};

export function ProjectForm({ initial, profiles, submitLabel, submitVariant = "default", onSubmit }: ProjectFormProps) {
  const { t } = useTranslation(["projects", "common"]);
  const { control, handleSubmit, setError, trigger } = useForm<ProjectValues, unknown, ProjectInput>({
    defaultValues: toValues(initial),
    resolver: projectResolver
  });
  const { errors, isSubmitting } = useFormState({ control });
  const modules = useFieldArray({ control, name: "modules" });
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
      className="flex flex-col gap-6"
      noValidate
      /** An error of the module list is not one field's, so editing a field would leave it there. */
      onChange={() => (errors.modules?.root ? void trigger("modules") : undefined)}
      onSubmit={(event) => void handleSubmit(submit)(event)}
    >
      <FieldGroup>
        <div className="grid gap-4 md:grid-cols-2">
          <FormTextField control={control} label={t("common:name")} name="name" />
          <FormTextField control={control} label={t("common:folder")} name="path" />
          <FormTextField
            control={control}
            description={t("form.mainBranchHint")}
            label={t("form.mainBranch")}
            name="mainBranch"
          />
          <FormTextField
            control={control}
            description={t("form.prepareHint")}
            label={t("form.prepare")}
            name="prepareCommand"
          />
          <FormTextField
            control={control}
            description={t("form.startHint")}
            label={t("form.start")}
            name="startCommand"
          />
          <FormTextField
            control={control}
            description={t("form.startUrlHint")}
            label={t("form.startUrl")}
            name="startUrl"
          />
        </div>
        <FormTextAreaField
          control={control}
          description={t("form.gateHint")}
          label={t("form.gate")}
          name="gateCommands"
        />
        <FormTextAreaField control={control} description={t("form.envHint")} label={t("form.env")} name="env" />
      </FieldGroup>

      <section className="flex flex-col gap-4">
        <h2 className="text-heading-h3">{t("common:modules")}</h2>
        {modules.fields.map((item, index) => (
          <ModuleFields
            control={control}
            index={index}
            key={item.id}
            onRemove={modules.fields.length > 1 ? () => modules.remove(index) : null}
            profiles={profiles}
          />
        ))}
        <FieldError errors={[errors.modules?.root]} />
        <Button
          className="self-start"
          onClick={() => modules.append(emptyModule())}
          startIcon={<PlusIcon />}
          variant="outline"
        >
          {t("form.addModule")}
        </Button>
      </section>

      <Controller
        control={control}
        name="lines"
        render={({ field }) => <LineFields lines={field.value} onChange={field.onChange} />}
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

      <Button className="self-start" loading={isSubmitting} type="submit" variant={submitVariant}>
        {submitLabel}
      </Button>
    </form>
  );
}
