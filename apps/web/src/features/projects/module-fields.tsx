import { Button, Card, CardAction, CardContent, CardHeader, CardTitle, FieldGroup } from "@szum-tech/design-system";
import type { Profile } from "@szumworks/shared";
import { Trash2Icon } from "lucide-react";
import { SelectField } from "~/components/select-field.tsx";
import { TextAreaField, TextField } from "~/components/text-fields.tsx";
import { ui } from "~/i18n/index.ts";
import type { ModuleValues } from "./project-form-values.ts";

type ModuleFieldsProps = {
  module: ModuleValues;
  profiles: Array<Profile>;
  onChange(module: ModuleValues): void;
  /** `null` for the last module: a project needs one. */
  onRemove: (() => void) | null;
};

export function ModuleFields({ module, profiles, onChange, onRemove }: ModuleFieldsProps) {
  const text = ui().projects.module;

  return (
    <Card>
      <CardHeader>
        <CardTitle>{module.name || text.new}</CardTitle>
        {onRemove ? (
          <CardAction>
            <Button aria-label={text.remove(module.name)} onClick={onRemove} size="icon-sm" variant="ghost">
              <Trash2Icon />
            </Button>
          </CardAction>
        ) : null}
      </CardHeader>
      <CardContent>
        <FieldGroup>
          <div className="grid gap-4 md:grid-cols-2">
            <TextField
              label={ui().common.name}
              onValueChange={(name) => onChange({ ...module, name })}
              value={module.name}
            />
            <TextField
              description={text.pathHint}
              label={ui().common.path}
              onValueChange={(path) => onChange({ ...module, path })}
              value={module.path}
            />
            <TextField
              label={text.technology}
              onValueChange={(technology) => onChange({ ...module, technology })}
              value={module.technology}
            />
            <SelectField
              label={text.profile}
              onValueChange={(profileId) => onChange({ ...module, profileId })}
              options={profiles.map((profile) => ({ label: profile.name, value: profile.id }))}
              value={module.profileId}
            />
          </div>
          <TextAreaField
            description={text.gateHint}
            label={text.gate}
            onValueChange={(gateCommands) => onChange({ ...module, gateCommands })}
            value={module.gateCommands}
          />
          <TextField
            description={module.implementer ? text.implementer(module.implementer) : ""}
            label={text.dependsOn}
            onValueChange={(dependsOn) => onChange({ ...module, dependsOn })}
            placeholder="packages/shared, packages/ui"
            value={module.dependsOn}
          />
        </FieldGroup>
      </CardContent>
    </Card>
  );
}
