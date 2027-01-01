import { Field, FieldLabel, FieldLegend, FieldSet, Switch } from "@szum-tech/design-system";
import { LineKind, MAX_AUTONOMY_LEVEL, type ProjectInput } from "@szumworks/shared";
import * as React from "react";

import { SelectField } from "~/components/select-field.tsx";
import { ui } from "~/i18n/index.ts";

const ORDER: Array<LineKind> = [LineKind.MAINTENANCE, LineKind.FEATURES, LineKind.DISCOVERY];

type LineFieldsProps = {
  lines: ProjectInput["lines"];
  onChange(lines: ProjectInput["lines"]): void;
};

export function LineFields({ lines, onChange }: LineFieldsProps) {
  const id = React.useId();
  const labels = ui().tasks.lines;
  const text = ui().projects.lines;
  const levels = text.levels.slice(0, MAX_AUTONOMY_LEVEL + 1).map((label, level) => ({ label, value: String(level) }));

  return (
    <FieldSet>
      <FieldLegend>{text.title}</FieldLegend>
      {ORDER.map((kind) => (
        <div className="grid items-end gap-4 md:grid-cols-2" key={kind}>
          <Field orientation="horizontal">
            <Switch
              checked={lines[kind].enabled}
              id={`${id}-${kind}`}
              onCheckedChange={(enabled) => onChange({ ...lines, [kind]: { ...lines[kind], enabled } })}
            />
            <FieldLabel htmlFor={`${id}-${kind}`}>{labels[kind]}</FieldLabel>
          </Field>
          <SelectField
            label={text.autonomy(labels[kind])}
            onValueChange={(level) => onChange({ ...lines, [kind]: { ...lines[kind], level: Number(level) } })}
            options={levels}
            value={String(lines[kind].level)}
          />
        </div>
      ))}
    </FieldSet>
  );
}
