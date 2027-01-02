import { Field, FieldLabel, FieldLegend, FieldSet, Switch } from "@szum-tech/design-system";
import { ROLE_PERMISSIONS } from "@szumworks/shared/constants/team";
import type { AgentCatalog } from "@szumworks/shared/schemas/agent-catalog";
import { BaseKind } from "@szumworks/shared/types/team";
import * as React from "react";
import { type Control, Controller, type UseFormSetValue, useWatch } from "react-hook-form";
import { useTranslation } from "react-i18next";

import { FormNumberField, FormSelectField, FormTextAreaField, FormTextField } from "~/components/ui/form-fields";
import { MODEL_ORDER, ROLE_ORDER } from "../constants/labels";
import type { AgentFormValues } from "../schemas/agent-form";
import { withPermission } from "../utils/agent-input";
import { AgentBaseField } from "./agent-base-field";

type AgentFieldsProps = {
  control: Control<AgentFormValues>;
  setValue: UseFormSetValue<AgentFormValues>;
  catalog: AgentCatalog;
  isBaseMissing: boolean;
};

/** Everything an agent is set to. What it does not set itself is shown with its default. */
export function AgentFields({ control, setValue, catalog, isBaseMissing }: AgentFieldsProps) {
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
      <Controller
        control={control}
        name="base"
        render={({ field, fieldState }) => (
          <AgentBaseField
            catalog={catalog}
            error={fieldState.error}
            isMissing={isBaseMissing}
            onChange={field.onChange}
            ref={field.ref}
            value={field.value}
          />
        )}
      />
      <div className="grid items-start gap-4 sm:grid-cols-2">
        <FormTextField control={control} label={t("common:name")} name="name" />
        <FormSelectField
          control={control}
          label={t("role")}
          name="role"
          /** Permissions belong to a role, so the ones taken from the old one mean nothing now. */
          onPicked={() => setValue("removedPermissions", [], { shouldDirty: true })}
          options={ROLE_ORDER.map((item) => ({ label: t(`roles.${item}`), value: item }))}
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
    </>
  );
}
