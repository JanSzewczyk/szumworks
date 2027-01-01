import { Field, FieldLabel, FieldLegend, FieldSet, Switch } from "@szum-tech/design-system";
import { MAX_AUTONOMY_LEVEL } from "@szumworks/shared/constants/project";
import type { ProjectInput } from "@szumworks/shared/schemas/project";
import { LineKind } from "@szumworks/shared/types/project";
import * as React from "react";
import { useTranslation } from "react-i18next";

import { SelectField } from "~/components/ui/select-field";

/** Every level there is now, from reading only to the highest one allowed. */
const LEVELS = [0, MAX_AUTONOMY_LEVEL] as const;

const ORDER: Array<LineKind> = [LineKind.MAINTENANCE, LineKind.FEATURES, LineKind.DISCOVERY];

type LineFieldsProps = {
  lines: ProjectInput["lines"];
  onChange(lines: ProjectInput["lines"]): void;
};

export function LineFields({ lines, onChange }: LineFieldsProps) {
  const { t } = useTranslation(["projects", "tasks"]);
  const id = React.useId();
  const levels = LEVELS.map((level) => ({ label: t(`lines.levels.${level}`), value: String(level) }));

  return (
    <FieldSet>
      <FieldLegend>{t("lines.title")}</FieldLegend>
      {ORDER.map((kind) => (
        <div className="grid items-end gap-4 md:grid-cols-2" key={kind}>
          <Field orientation="horizontal">
            <Switch
              checked={lines[kind].enabled}
              id={`${id}-${kind}`}
              onCheckedChange={(enabled) => onChange({ ...lines, [kind]: { ...lines[kind], enabled } })}
            />
            <FieldLabel htmlFor={`${id}-${kind}`}>{t(`tasks:lines.${kind}`)}</FieldLabel>
          </Field>
          <SelectField
            label={t("lines.autonomy", { line: t(`tasks:lines.${kind}`) })}
            onValueChange={(level) => onChange({ ...lines, [kind]: { ...lines[kind], level: Number(level) } })}
            options={levels}
            value={String(lines[kind].level)}
          />
        </div>
      ))}
    </FieldSet>
  );
}
