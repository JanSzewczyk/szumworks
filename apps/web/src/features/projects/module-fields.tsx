import { Button, Card, CardAction, CardContent, CardHeader, CardTitle, FieldGroup } from "@szum-tech/design-system";
import type { Profile, ProjectInput } from "@szumworks/shared";
import { Trash2Icon } from "lucide-react";
import { type Control, Controller, useWatch } from "react-hook-form";

import { FormTextAreaField, FormTextField } from "~/components/form-fields.tsx";
import { SelectField } from "~/components/select-field.tsx";
import { ui } from "~/i18n/index.ts";

import type { ProjectValues } from "./project-form-values.ts";

type ModuleFieldsProps = {
  control: Control<ProjectValues, unknown, ProjectInput>;
  index: number;
  profiles: Array<Profile>;
  /** `null` for the last module: a project needs one. */
  onRemove: (() => void) | null;
};

export function ModuleFields({ control, index, profiles, onRemove }: ModuleFieldsProps) {
  const name = useWatch({ control, name: `modules.${index}.name` });
  const implementer = useWatch({ control, name: `modules.${index}.implementer` });
  const text = ui().projects.module;

  return (
    <Card>
      <CardHeader>
        <CardTitle>{name || text.new}</CardTitle>
        {onRemove ? (
          <CardAction>
            <Button aria-label={text.remove(name)} onClick={onRemove} size="icon-sm" variant="ghost">
              <Trash2Icon />
            </Button>
          </CardAction>
        ) : null}
      </CardHeader>
      <CardContent>
        <FieldGroup>
          <div className="grid gap-4 md:grid-cols-2">
            <FormTextField control={control} label={ui().common.name} name={`modules.${index}.name`} />
            <FormTextField
              control={control}
              description={text.pathHint}
              label={ui().common.path}
              name={`modules.${index}.path`}
            />
            <FormTextField control={control} label={text.technology} name={`modules.${index}.technology`} />
            <Controller
              control={control}
              name={`modules.${index}.profileId`}
              render={({ field }) => (
                <SelectField
                  label={text.profile}
                  onValueChange={field.onChange}
                  options={profiles.map((profile) => ({ label: profile.name, value: profile.id }))}
                  value={field.value}
                />
              )}
            />
          </div>
          <FormTextAreaField
            control={control}
            description={text.gateHint}
            label={text.gate}
            name={`modules.${index}.gateCommands`}
          />
          <FormTextField
            control={control}
            description={implementer ? text.implementer(implementer) : ""}
            label={text.dependsOn}
            name={`modules.${index}.dependsOn`}
            placeholder="packages/shared, packages/ui"
          />
        </FieldGroup>
      </CardContent>
    </Card>
  );
}
