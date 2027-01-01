import { ROLE_PERMISSIONS } from "@szumworks/shared/constants/team";
import {
  type Limits,
  LimitsSchema,
  type MemberOverrides,
  type MemberSettings,
  MemberSettingsSchema,
  type Scope,
  type TemplateInput,
  TemplateInputSchema
} from "@szumworks/shared/schemas/team";
import { BaseKind, MemberRole, Origin, type Permission } from "@szumworks/shared/types/team";
import i18next from "i18next";

export type ResolvedMember = {
  settings: MemberSettings;
  origins: Record<keyof MemberSettings, Origin>;
};

const SETTING_KEYS = MemberSettingsSchema.keyof().options;

/** The settings a member works with, and where each of them comes from. */
export function resolveMember(
  limits: Limits,
  template: MemberOverrides | null,
  overrides: MemberOverrides
): ResolvedMember {
  const defaults: MemberOverrides = {
    ...limits,
    base: { kind: BaseKind.NONE, ref: "" },
    description: "",
    name: "",
    removedPermissions: [],
    role: MemberRole.DEVELOPER
  };
  const levels = [
    { origin: Origin.MEMBER, values: overrides },
    { origin: Origin.TEMPLATE, values: template ?? {} },
    { origin: Origin.DEFAULT, values: defaults }
  ];
  const picked = SETTING_KEYS.map((key) => {
    const level = levels.find(({ values }) => values[key] !== undefined) ?? levels[2];
    return { key, origin: level?.origin ?? Origin.DEFAULT, value: level?.values[key] };
  });
  return {
    origins: Object.fromEntries(picked.map(({ key, origin }) => [key, origin])) as ResolvedMember["origins"],
    settings: Object.fromEntries(picked.map(({ key, value }) => [key, value])) as MemberSettings
  };
}

/** What is wrong with settings that are about to be used, in the user's words. */
export function settingsProblems(settings: MemberSettings): Array<string> {
  const { base, description, name, role, removedPermissions } = settings;
  const allowed = ROLE_PERMISSIONS[role];
  const { model, maxTurns, timeoutMinutes, maxCostUsd } = settings;
  const limitsValid = LimitsSchema.safeParse({ maxCostUsd, maxTurns, model, timeoutMinutes }).success;
  return [
    ...(limitsValid ? [] : [i18next.t("member:limits")]),
    ...(name === "" ? [i18next.t("member:name")] : []),
    ...(base.kind === BaseKind.NONE && description === "" ? [i18next.t("member:describe")] : []),
    ...(base.kind !== BaseKind.NONE && base.ref === "" ? [i18next.t("member:pickBase")] : []),
    ...(removedPermissions.every((permission) => allowed.includes(permission)) ? [] : [i18next.t("member:permissions")])
  ];
}

export function effectivePermissions(settings: Pick<MemberSettings, "role" | "removedPermissions">): Array<Permission> {
  return ROLE_PERMISSIONS[settings.role].filter((permission) => !settings.removedPermissions.includes(permission));
}

export function inScope(scope: Scope, modulePath: string): boolean {
  return scope.kind === "project" || scope.paths.includes(modulePath);
}

/** A template holds what someone chose; what only comes from the defaults keeps following them. */
export function templateFrom({ settings, origins }: ResolvedMember): TemplateInput {
  const chosen = SETTING_KEYS.filter((key) => origins[key] !== Origin.DEFAULT).map((key) => [key, settings[key]]);
  return TemplateInputSchema.parse({ ...Object.fromEntries(chosen), name: settings.name, role: settings.role });
}
