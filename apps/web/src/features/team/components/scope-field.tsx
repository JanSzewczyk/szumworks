import { Checkbox, Field, FieldError, FieldLabel, FieldLegend, FieldSet, Switch } from "@szum-tech/design-system";
import type { Project } from "@szumworks/shared/schemas/project";
import type { Scope } from "@szumworks/shared/schemas/team";
import * as React from "react";
import { useTranslation } from "react-i18next";

type ScopeFieldProps = {
  value: Scope;
  modules: Project["modules"];
  onChange(scope: Scope): void;
  error?: string | undefined;
};

/** The whole project, or the modules someone is responsible for. */
export function ScopeField({ value, modules, onChange, error }: ScopeFieldProps) {
  const { t } = useTranslation("team");
  const id = React.useId();
  const paths = value.kind === "modules" ? value.paths : [];
  const gone = paths
    .filter((path) => !modules.some((module) => module.path === path))
    .map((path) => ({ name: t("goneModule", { path }), path }));

  return (
    <FieldSet>
      <FieldLegend>{t("scope")}</FieldLegend>
      <Field orientation="horizontal">
        <Switch
          checked={value.kind === "project"}
          id={`${id}-project`}
          onCheckedChange={(whole) => onChange(whole ? { kind: "project" } : { kind: "modules", paths: [] })}
        />
        <FieldLabel htmlFor={`${id}-project`}>{t("wholeProject")}</FieldLabel>
      </Field>
      {value.kind === "modules"
        ? [...modules, ...gone].map((module) => (
            <Field key={module.path} orientation="horizontal">
              <Checkbox
                checked={paths.includes(module.path)}
                id={`${id}-${module.path}`}
                onCheckedChange={(checked) => {
                  const others = paths.filter((path) => path !== module.path);
                  onChange({ kind: "modules", paths: checked === true ? [...others, module.path] : others });
                }}
              />
              <FieldLabel htmlFor={`${id}-${module.path}`}>{module.name}</FieldLabel>
            </Field>
          ))
        : null}
      {error ? <FieldError>{error}</FieldError> : null}
    </FieldSet>
  );
}
