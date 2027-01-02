import { Field, FieldLabel, FieldLegend, FieldSet, Switch } from "@szum-tech/design-system";
import { ROLE_PERMISSIONS } from "@szumworks/shared/constants/team";
import type { MemberSettings } from "@szumworks/shared/schemas/team";
import { BaseKind } from "@szumworks/shared/types/team";
import * as React from "react";
import { type Control, Controller, type UseFormSetValue, useWatch } from "react-hook-form";
import { useTranslation } from "react-i18next";

import { FormNumberField, FormSelectField, FormTextAreaField, FormTextField } from "~/components/ui/form-fields";
import { MODEL_ORDER, ROLE_ORDER } from "../constants/labels";
import type { AgentFormValues } from "../schemas/agent-form";
import { withPermission } from "../utils/agent-input";

type AgentFieldsProps = {
  control: Control<AgentFormValues, unknown, MemberSettings>;
  setValue: UseFormSetValue<AgentFormValues>;
};

/** Everything an agent is set to. What it does not set itself is shown with its default. */
export function AgentFields({ control, setValue }: AgentFieldsProps) {
  const { t } = useTranslation(["team", "common", "settings"]);
  const id = React.useId();
  const [base, role] = useWatch({ control, name: ["base", "role"] });

  /** What the description is for depends on what the agent has besides it. */
  const about = {
    [BaseKind.AGENT]: { label: t("agentDialog.extra") },
    [BaseKind.COMMAND]: { label: t("description") },
    [BaseKind.NONE]: { description: t("agentDialog.noBase"), label: t("agentDialog.noBaseLabel") },
    [BaseKind.SKILL]: { label: t("agentDialog.extra") }
  }[base.kind];

  return (
    <>
      <div className="grid items-start gap-4 sm:grid-cols-2">
        <FormTextField control={control} label={t("common:name")} name="name" />
        <FormSelectField
          control={control}
          label={t("role")}
          name="role"
          /** Permissions belong to a role, so the ones taken from the old one mean nothing now. */
          onPicked={() => setValue("removedPermissions", [], { shouldDirty: true })}
          options={ROLE_ORDER.map((item) => ({ label: t(`roles.${item}`), value: item }))}
          placeholder={t("chooseRole")}
        />
      </div>
      <FormTextAreaField control={control} name="description" {...about} />
      <div className="grid grid-cols-2 items-start gap-4 sm:grid-cols-4">
        <FormSelectField
          control={control}
          label={t("common:model")}
          name="model"
          options={MODEL_ORDER.map((model) => ({ label: model, value: model }))}
        />
        <FormNumberField control={control} label={t("settings:limits.turns")} name="maxTurns" />
        <FormNumberField control={control} label={t("settings:limits.minutes")} name="timeoutMinutes" />
        <FormNumberField control={control} label={t("settings:limits.cost")} name="maxCostUsd" />
      </div>
      {role === "" ? null : (
        <Controller
          control={control}
          name="removedPermissions"
          render={({ field }) => (
            <FieldSet>
              <FieldLegend>{t("permissionsTitle")}</FieldLegend>
              <div className="grid gap-x-4 gap-y-3 sm:grid-cols-2">
                {ROLE_PERMISSIONS[role].map((permission) => (
                  <Field key={permission} orientation="horizontal">
                    <Switch
                      checked={!field.value.includes(permission)}
                      id={`${id}-${permission}`}
                      onCheckedChange={(isGranted) =>
                        field.onChange(withPermission({ removedPermissions: field.value, role }, permission, isGranted))
                      }
                    />
                    <FieldLabel htmlFor={`${id}-${permission}`}>{t(`permissions.${permission}`)}</FieldLabel>
                  </Field>
                ))}
              </div>
            </FieldSet>
          )}
        />
      )}
    </>
  );
}
