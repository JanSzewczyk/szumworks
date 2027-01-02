import { Button, Card, CardAction, CardContent, CardHeader, CardTitle, FieldGroup } from "@szum-tech/design-system";
import type { Profile } from "@szumworks/shared/schemas/profile";
import type { ProjectInput } from "@szumworks/shared/schemas/project";
import { Trash2Icon } from "lucide-react";
import { type Control, Controller, useWatch } from "react-hook-form";
import { useTranslation } from "react-i18next";

import { FormTextField } from "~/components/ui/form-fields";
import { SelectField } from "~/components/ui/select-field";

import type { ProjectValues } from "../schemas/project-form-values";
import { CommandsField } from "./list-fields";

type ModuleFieldsProps = {
  control: Control<ProjectValues, unknown, ProjectInput>;
  index: number;
  profiles: Array<Profile>;
  /** `null` for the last module: a project needs one. */
  onRemove: (() => void) | null;
};

/** One module's fields, without a frame of their own. */
export function ModuleInputs({ control, index, profiles }: Omit<ModuleFieldsProps, "onRemove">) {
  const { t } = useTranslation(["projects", "common"]);
  const name = useWatch({ control, name: `modules.${index}.name` });
  const implementer = useWatch({ control, name: `modules.${index}.implementer` });

  return (
    <FieldGroup>
      <div className="grid gap-4 md:grid-cols-2">
        <FormTextField control={control} label={t("common:name")} name={`modules.${index}.name`} />
        <FormTextField
          control={control}
          description={t("module.pathHint")}
          label={t("common:path")}
          name={`modules.${index}.path`}
        />
        <FormTextField control={control} label={t("module.technology")} name={`modules.${index}.technology`} />
        <Controller
          control={control}
          name={`modules.${index}.profileId`}
          render={({ field }) => (
            <SelectField
              label={t("module.profile")}
              onValueChange={field.onChange}
              options={profiles.map((profile) => ({ label: profile.name, value: profile.id }))}
              value={field.value}
            />
          )}
        />
      </div>
      <CommandsField
        control={control}
        description={t("module.gateHint")}
        inputLabel={(number) => t("module.command", { name: name || t("module.new"), number })}
        legend={t("module.gate")}
        name={`modules.${index}.gateCommands`}
      />
      <FormTextField
        control={control}
        description={implementer ? t("module.implementer", { name: implementer }) : ""}
        label={t("module.dependsOn")}
        name={`modules.${index}.dependsOn`}
        placeholder="packages/shared, packages/ui"
      />
    </FieldGroup>
  );
}

export function ModuleFields({ control, index, profiles, onRemove }: ModuleFieldsProps) {
  const { t } = useTranslation("projects");
  const name = useWatch({ control, name: `modules.${index}.name` });

  return (
    <Card>
      <CardHeader>
        <CardTitle>{name || t("module.new")}</CardTitle>
        {onRemove ? (
          <CardAction>
            <Button aria-label={t("module.remove", { name })} onClick={onRemove} size="icon-sm" variant="ghost">
              <Trash2Icon />
            </Button>
          </CardAction>
        ) : null}
      </CardHeader>
      <CardContent>
        <ModuleInputs control={control} index={index} profiles={profiles} />
      </CardContent>
    </Card>
  );
}
