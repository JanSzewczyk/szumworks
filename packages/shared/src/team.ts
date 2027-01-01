import i18next from "i18next";
import { z } from "zod";

export const MemberRole = {
  ARCHITECT: "architect",
  DEVELOPER: "developer",
  QA: "qa",
  RESEARCHER: "researcher",
  REVIEWER: "reviewer",
  SPECIALIST: "specialist",
  TESTER: "tester"
} as const;

export type MemberRole = (typeof MemberRole)[keyof typeof MemberRole];

export const Permission = {
  ADD_CARDS: "add-cards",
  EDIT_CODE: "edit-code",
  EDIT_TESTS: "edit-tests",
  READ: "read",
  RUN_APP: "run-app",
  RUN_COMMANDS: "run-commands",
  WRITE_NOTES: "write-notes"
} as const;

export type Permission = (typeof Permission)[keyof typeof Permission];

const { READ, EDIT_CODE, EDIT_TESTS, RUN_COMMANDS, RUN_APP, WRITE_NOTES, ADD_CARDS } = Permission;

/** The most a role may do. A member can only take permissions away. */
export const ROLE_PERMISSIONS: Record<MemberRole, ReadonlyArray<Permission>> = {
  [MemberRole.DEVELOPER]: [READ, EDIT_CODE, EDIT_TESTS, RUN_COMMANDS],
  [MemberRole.TESTER]: [READ, EDIT_TESTS, RUN_COMMANDS],
  [MemberRole.REVIEWER]: [READ, RUN_COMMANDS],
  [MemberRole.QA]: [READ, RUN_COMMANDS, RUN_APP],
  [MemberRole.RESEARCHER]: [READ, WRITE_NOTES],
  [MemberRole.ARCHITECT]: [READ, WRITE_NOTES],
  [MemberRole.SPECIALIST]: [READ, ADD_CARDS]
};

export const BaseKind = {
  AGENT: "agent",
  COMMAND: "command",
  NONE: "none",
  SKILL: "skill"
} as const;

export type BaseKind = (typeof BaseKind)[keyof typeof BaseKind];

export const MemberModel = {
  HAIKU: "haiku",
  OPUS: "opus",
  SONNET: "sonnet"
} as const;

export type MemberModel = (typeof MemberModel)[keyof typeof MemberModel];

/** What a member is built on: a catalog entry, a shell command, or nothing but its description. */
export const MemberBaseSchema = z.strictObject({
  kind: z.enum(BaseKind),
  ref: z.string().trim()
});

export type MemberBase = z.infer<typeof MemberBaseSchema>;

/** The message covers the type too, so that text that is not a number is explained in the user's language. */
const costError = { error: () => i18next.t("validation:costPositive") };
const turnsError = { error: () => i18next.t("validation:turnsPositive") };
const timeError = { error: () => i18next.t("validation:timePositive") };

export const LimitsSchema = z.strictObject({
  maxCostUsd: z.number(costError).positive(costError),
  maxTurns: z.number(turnsError).int(turnsError).min(1, turnsError),
  model: z.enum(MemberModel),
  timeoutMinutes: z.number(timeError).int(timeError).min(1, timeError)
});

export type Limits = z.infer<typeof LimitsSchema>;

export const DEFAULT_LIMITS: Limits = { maxCostUsd: 5, maxTurns: 60, model: "sonnet", timeoutMinutes: 30 };

/** Everything a member inherits: defaults, then its template, then the project. */
export const MemberSettingsSchema = LimitsSchema.extend({
  base: MemberBaseSchema,
  description: z.string().trim(),
  name: z
    .string()
    .trim()
    .min(1, { error: () => i18next.t("validation:name") }),
  removedPermissions: z.array(z.enum(Permission)),
  role: z.enum(MemberRole)
});

export type MemberSettings = z.infer<typeof MemberSettingsSchema>;

/** Only what differs from the level above; a missing key is inherited. */
export const MemberOverridesSchema = MemberSettingsSchema.partial();

export type MemberOverrides = z.infer<typeof MemberOverridesSchema>;

export const Origin = {
  DEFAULT: "default",
  MEMBER: "member",
  TEMPLATE: "template"
} as const;

export type Origin = (typeof Origin)[keyof typeof Origin];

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

/** The whole project, or some of its modules. An empty list never means "everything". */
export const ScopeSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("project") }),
  z.strictObject({
    kind: z.literal("modules"),
    paths: z.array(z.string().min(1)).min(1, { error: () => i18next.t("validation:chooseModule") })
  })
]);

export type Scope = z.infer<typeof ScopeSchema>;

export function inScope(scope: Scope, modulePath: string): boolean {
  return scope.kind === "project" || scope.paths.includes(modulePath);
}

export const MemberInputSchema = z.strictObject({
  enabled: z.boolean(),
  /** The developer who gets a module's tasks unless a task names another. */
  isDefault: z.boolean(),
  overrides: MemberOverridesSchema.strict(),
  scope: ScopeSchema,
  templateId: z.string().nullable()
});

export type MemberInput = z.infer<typeof MemberInputSchema>;

export const MemberSchema = z.object({
  /** The base is an agent or skill that the catalog no longer has. */
  baseMissing: z.boolean(),
  enabled: z.boolean(),
  id: z.string(),
  isDefault: z.boolean(),
  /** Modules of the scope that the project no longer has. */
  missingModules: z.array(z.string()),
  origins: z.record(z.string(), z.enum(Origin)),
  overrides: MemberOverridesSchema,
  projectId: z.string(),
  scope: ScopeSchema,
  settings: MemberSettingsSchema,
  templateId: z.string().nullable(),
  versions: z.array(z.object({ createdAt: z.iso.datetime(), version: z.number().int() }))
});

export type Member = z.infer<typeof MemberSchema>;

export const MemberListSchema = z.array(MemberSchema);

/** A template always names its member and says which role it is. */
export const TemplateInputSchema = MemberOverridesSchema.required({ name: true, role: true }).strict();

export type TemplateInput = z.infer<typeof TemplateInputSchema>;

export const TemplateSchema = z.object({
  id: z.string(),
  settings: TemplateInputSchema,
  /** Names of the projects whose members use it, one entry per member. */
  usedIn: z.array(z.string())
});

export type Template = z.infer<typeof TemplateSchema>;

export const TemplateListSchema = z.array(TemplateSchema);

/** A template holds what someone chose; what only comes from the defaults keeps following them. */
export function templateFrom({ settings, origins }: ResolvedMember): TemplateInput {
  const chosen = SETTING_KEYS.filter((key) => origins[key] !== Origin.DEFAULT).map((key) => [key, settings[key]]);
  return TemplateInputSchema.parse({ ...Object.fromEntries(chosen), name: settings.name, role: settings.role });
}
