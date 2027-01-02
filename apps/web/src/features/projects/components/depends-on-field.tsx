import { Checkbox, Field, FieldError, FieldLabel, FieldLegend, FieldSet } from "@szum-tech/design-system";
import type { ProjectInput } from "@szumworks/shared/schemas/project";
import * as React from "react";
import { type Control, useController, useWatch } from "react-hook-form";
import { useTranslation } from "react-i18next";

import type { ProjectValues } from "../schemas/project-form-values";
import { dependencyOptions } from "../utils/dependency-options";
import { SourceHint } from "./source-hint";

type DependsOnFieldProps = {
  control: Control<ProjectValues, unknown, ProjectInput>;
  /** Of the module that depends on the others. */
  index: number;
  /** `file:line` the scan read a dependency in. */
  sourceOf(path: string): string | null;
};

/** The other modules this one needs; nothing when there is none to choose. */
export function DependsOnField({ control, index, sourceOf }: DependsOnFieldProps) {
  const { t } = useTranslation("projects");
  const id = React.useId();
  const modules = useWatch({ control, name: "modules" });
  const { field, fieldState } = useController({ control, name: `modules.${index}.dependsOn` });
  const options = dependencyOptions(modules, index, field.value);
  const chosen = new Set(field.value);
  if (options.length === 0) return null;

  return (
    <FieldSet className="gap-2" data-invalid={Boolean(fieldState.error)}>
      <FieldLegend variant="label">{t("module.dependsOn")}</FieldLegend>
      <div className="flex flex-wrap gap-x-6 gap-y-2">
        {options.map(({ path, name }) => {
          const source = chosen.has(path) ? sourceOf(path) : null;
          return (
            <Field className="w-auto" key={path} orientation="horizontal">
              <Checkbox
                checked={chosen.has(path)}
                id={`${id}-${path}`}
                onBlur={field.onBlur}
                onCheckedChange={(checked) =>
                  field.onChange(
                    checked === true ? [...field.value, path] : field.value.filter((other) => other !== path)
                  )
                }
              />
              <FieldLabel className="font-normal break-all" htmlFor={`${id}-${path}`}>
                {name}
              </FieldLabel>
              {source ? <SourceHint source={source} /> : null}
            </Field>
          );
        })}
      </div>
      <FieldError errors={[fieldState.error]} />
    </FieldSet>
  );
}
