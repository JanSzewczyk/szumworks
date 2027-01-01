import {
  Badge,
  Button,
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
  Switch
} from "@szum-tech/design-system";
import { ROLE_PERMISSIONS } from "@szumworks/shared/constants/team";
import type { AgentCatalog } from "@szumworks/shared/schemas/agent-catalog";
import type { MemberOverrides, MemberSettings } from "@szumworks/shared/schemas/team";
import { BaseKind, type MemberRole, Origin, type Permission } from "@szumworks/shared/types/team";
import { suggestNames } from "@szumworks/shared/utils/agent-catalog";
import type { ResolvedMember } from "@szumworks/shared/utils/member";
import * as React from "react";
import { useTranslation } from "react-i18next";

import { SelectField } from "~/components/ui/select-field";
import { NumberField, TextAreaField, TextField } from "~/components/ui/text-fields";

import { BASE_KIND_ORDER, MODEL_ORDER, ROLE_ORDER } from "../constants/labels";

type OriginNoteProps = {
  /** `null` when the value is set on this level. */
  inheritedFrom: Origin | null;
  onReset(): void;
};

/** Where the value above comes from, and the way back to the inherited one. */
function OriginNote({ inheritedFrom, onReset }: OriginNoteProps) {
  const { t } = useTranslation("team");

  return (
    <div className="flex items-center gap-2">
      <Badge variant={inheritedFrom ? "outline" : "primary"}>{t(`origins.${inheritedFrom ?? Origin.MEMBER}`)}</Badge>
      {inheritedFrom ? null : (
        <Button onClick={onReset} size="sm" variant="link">
          {t("reset")}
        </Button>
      )}
    </div>
  );
}

type SettingsFieldsProps = {
  /** What is set on this level; everything else comes from `inherited`. */
  overrides: MemberOverrides;
  inherited: ResolvedMember;
  catalog: AgentCatalog;
  onChange(overrides: MemberOverrides): void;
};

export function SettingsFields({ overrides, inherited, catalog, onChange }: SettingsFieldsProps) {
  const { t } = useTranslation(["team", "common", "settings"]);
  const id = React.useId();
  const values: MemberSettings = { ...inherited.settings, ...overrides };
  const entries = catalog.entries.filter((entry) => entry.kind === values.base.kind);
  const names = [...new Set(entries.map((entry) => entry.name))];
  const chosen = entries.find((entry) => entry.name === values.base.ref);
  const missing = values.base.ref !== "" && !chosen;

  const suggestions =
    missing && (values.base.kind === BaseKind.AGENT || values.base.kind === BaseKind.SKILL)
      ? suggestNames(values.base.ref, values.base.kind, catalog.entries)
      : [];

  function set(changes: MemberOverrides): void {
    onChange({ ...overrides, ...changes });
  }

  function note(key: keyof MemberSettings) {
    /** Without a template there is no name or role to go back to. */
    if ((key === "name" || key === "role") && inherited.origins[key] === Origin.DEFAULT) return null;
    const own = overrides[key] !== undefined;
    return (
      <OriginNote
        inheritedFrom={own ? null : inherited.origins[key]}
        onReset={() => {
          const { [key]: removed, ...rest } = overrides;
          onChange(rest);
        }}
      />
    );
  }

  function setPermission(permission: Permission, granted: boolean): void {
    const others = values.removedPermissions.filter((item) => item !== permission);
    set({ removedPermissions: granted ? others : [...others, permission] });
  }

  const limits = [
    { key: "maxTurns", label: t("settings:limits.turns") },
    { key: "timeoutMinutes", label: t("settings:limits.minutes") },
    { key: "maxCostUsd", label: t("settings:limits.cost") }
  ] as const;

  return (
    <FieldGroup>
      <div className="grid items-start gap-4 md:grid-cols-2">
        <div className="flex flex-col gap-2">
          <TextField label={t("common:name")} onValueChange={(name) => set({ name })} value={values.name} />
          {note("name")}
        </div>
        <div className="flex flex-col gap-2">
          <SelectField
            label={t("role")}
            /** Permissions belong to a role, so the ones removed under the old role are dropped. */
            onValueChange={(role) => set({ removedPermissions: [], role: role as MemberRole })}
            options={ROLE_ORDER.map((role) => ({ label: t(`roles.${role}`), value: role }))}
            value={values.role}
          />
          {note("role")}
        </div>
        <div className="flex flex-col gap-2">
          <SelectField
            label={t("baseKind")}
            onValueChange={(kind) => set({ base: { kind: kind as BaseKind, ref: "" } })}
            options={BASE_KIND_ORDER.map((kind) => ({ label: t(`baseKinds.${kind}`), value: kind }))}
            value={values.base.kind}
          />
          {note("base")}
        </div>
        {values.base.kind === BaseKind.AGENT || values.base.kind === BaseKind.SKILL ? (
          <div className="flex flex-col gap-2">
            <SelectField
              label={t("base")}
              onValueChange={(ref) => set({ base: { kind: values.base.kind, ref } })}
              options={(missing ? [values.base.ref, ...names] : names).map((name) => ({ label: name, value: name }))}
              value={values.base.ref}
            />
            <FieldDescription>
              {missing
                ? `${t("unknownName")}${suggestions.length > 0 ? t("maybe", { names: suggestions.join(", ") }) : ""}`
                : (chosen?.description.slice(0, 200) ?? "")}
            </FieldDescription>
          </div>
        ) : null}
        {values.base.kind === BaseKind.COMMAND ? (
          <TextField
            label={t("command")}
            onValueChange={(ref) => set({ base: { kind: BaseKind.COMMAND, ref } })}
            placeholder="npm run generate"
            value={values.base.ref}
          />
        ) : null}
      </div>

      <div className="flex flex-col gap-2">
        <TextAreaField
          description={t("descriptionHint")}
          label={t("description")}
          onValueChange={(description) => set({ description })}
          value={values.description}
        />
        {note("description")}
      </div>

      <div className="grid items-start gap-4 md:grid-cols-4">
        <div className="flex flex-col gap-2">
          <SelectField
            label={t("common:model")}
            onValueChange={(model) => set({ model: model as MemberSettings["model"] })}
            options={MODEL_ORDER.map((model) => ({ label: model, value: model }))}
            value={values.model}
          />
          {note("model")}
        </div>
        {limits.map(({ key, label }) => (
          <div className="flex flex-col gap-2" key={key}>
            <NumberField label={label} onValueChange={(value) => set({ [key]: value })} value={values[key]} />
            {note(key)}
          </div>
        ))}
      </div>

      <FieldSet>
        <FieldLegend>{t("permissionsTitle")}</FieldLegend>
        <FieldDescription>{t("permissionsHint")}</FieldDescription>
        {ROLE_PERMISSIONS[values.role].map((permission) => (
          <Field key={permission} orientation="horizontal">
            <Switch
              checked={!values.removedPermissions.includes(permission)}
              id={`${id}-${permission}`}
              onCheckedChange={(granted) => setPermission(permission, granted)}
            />
            <FieldLabel htmlFor={`${id}-${permission}`}>{t(`permissions.${permission}`)}</FieldLabel>
          </Field>
        ))}
        {note("removedPermissions")}
      </FieldSet>
    </FieldGroup>
  );
}
