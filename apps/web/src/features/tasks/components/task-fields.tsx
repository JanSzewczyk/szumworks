import { Checkbox, Field, FieldLabel } from "@szum-tech/design-system";
import type { Project } from "@szumworks/shared/schemas/project";
import type { TaskInput } from "@szumworks/shared/schemas/task";
import type { Member } from "@szumworks/shared/schemas/team";
import * as React from "react";
import { type Control, Controller } from "react-hook-form";
import { useTranslation } from "react-i18next";

import { SelectField } from "~/components/ui/select-field";

import { KIND_ORDER } from "../constants/labels";
import type { TaskFields } from "../schemas/task-values";

/** A select cannot hold an empty value. */
const BY_MODULE = "module";

type CheckboxRowProps = {
  label: string;
  checked: boolean;
  disabled?: boolean;
  onCheckedChange(checked: boolean): void;
};

export function CheckboxRow({ label, checked, disabled = false, onCheckedChange }: CheckboxRowProps) {
  const id = React.useId();

  return (
    <Field orientation="horizontal">
      <Checkbox checked={checked} disabled={disabled} id={id} onCheckedChange={(v) => onCheckedChange(v === true)} />
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
    </Field>
  );
}

type FieldProps = {
  control: Control<TaskFields, unknown, TaskInput>;
};

type KindFieldProps = FieldProps & {
  disabled: boolean;
  onChange(kind: string): void;
};

/** A task or a feature. Slices are not made by hand. */
export function KindField({ control, disabled, onChange }: KindFieldProps) {
  const { t } = useTranslation("tasks");

  return (
    <Controller
      control={control}
      name="kind"
      render={({ field }) => (
        <SelectField
          description={t("kindHint")}
          disabled={disabled}
          label={t("kind")}
          onValueChange={(kind) => {
            field.onChange(kind);
            onChange(kind);
          }}
          options={KIND_ORDER.map((kind) => ({ label: t(`kinds.${kind}`), value: kind }))}
          value={field.value}
        />
      )}
    />
  );
}

type ModulesFieldProps = FieldProps & {
  modules: Project["modules"];
};

export function ModulesField({ control, modules }: ModulesFieldProps) {
  const { t } = useTranslation("tasks");

  return (
    <Controller
      control={control}
      name="modulePaths"
      render={({ field }) => (
        <fieldset className="flex flex-col gap-2">
          <legend className="text-body-sm mb-2">{t("modulesLegend")}</legend>
          {modules.map((module) => (
            <CheckboxRow
              checked={field.value.includes(module.path)}
              key={module.path}
              label={module.name}
              onCheckedChange={(checked) =>
                field.onChange(
                  checked ? [...field.value, module.path] : field.value.filter((path) => path !== module.path)
                )
              }
            />
          ))}
        </fieldset>
      )}
    />
  );
}

type MemberFieldProps = FieldProps & {
  developers: Array<Member>;
};

export function MemberField({ control, developers }: MemberFieldProps) {
  const { t } = useTranslation("tasks");

  return (
    <Controller
      control={control}
      name="memberId"
      render={({ field }) => (
        <SelectField
          label={t("member")}
          onValueChange={(value) => field.onChange(value === BY_MODULE ? null : value)}
          options={[
            { label: t("memberByModule"), value: BY_MODULE },
            ...developers.map(({ enabled, id, settings: { name } }) => ({
              label: enabled ? name : t("memberOff", { name }),
              value: id
            }))
          ]}
          value={field.value ?? BY_MODULE}
        />
      )}
    />
  );
}
