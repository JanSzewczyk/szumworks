import { Field, FieldLabel, FieldLegend, FieldSet, Switch } from "@szum-tech/design-system";
import { LineKind, MAX_AUTONOMY_LEVEL, type ProjectInput } from "@szumworks/shared";
import * as React from "react";

import { SelectField } from "~/components/select-field.tsx";

const LABELS: Record<LineKind, string> = {
  [LineKind.MAINTENANCE]: "Utrzymanie",
  [LineKind.FEATURES]: "Nowe funkcje",
  [LineKind.DISCOVERY]: "Odkrywanie"
};

const ORDER: Array<LineKind> = [LineKind.MAINTENANCE, LineKind.FEATURES, LineKind.DISCOVERY];

const LEVELS = ["Poziom 0: czyta i raportuje", "Poziom 1: przygotowuje zmianę"]
  .slice(0, MAX_AUTONOMY_LEVEL + 1)
  .map((label, level) => ({ label, value: String(level) }));

type LineFieldsProps = {
  lines: ProjectInput["lines"];
  onChange(lines: ProjectInput["lines"]): void;
};

export function LineFields({ lines, onChange }: LineFieldsProps) {
  const id = React.useId();

  return (
    <FieldSet>
      <FieldLegend>Linie pracy</FieldLegend>
      {ORDER.map((kind) => (
        <div className="grid items-end gap-4 md:grid-cols-2" key={kind}>
          <Field orientation="horizontal">
            <Switch
              checked={lines[kind].enabled}
              id={`${id}-${kind}`}
              onCheckedChange={(enabled) => onChange({ ...lines, [kind]: { ...lines[kind], enabled } })}
            />
            <FieldLabel htmlFor={`${id}-${kind}`}>{LABELS[kind]}</FieldLabel>
          </Field>
          <SelectField
            label={`Samodzielność: ${LABELS[kind]}`}
            onValueChange={(level) => onChange({ ...lines, [kind]: { ...lines[kind], level: Number(level) } })}
            options={LEVELS}
            value={String(lines[kind].level)}
          />
        </div>
      ))}
    </FieldSet>
  );
}
