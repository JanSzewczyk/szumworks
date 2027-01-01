import { z } from "zod";

export const MemberRole = {
  DEVELOPER: "developer",
  TESTER: "tester",
  REVIEWER: "reviewer",
  QA: "qa",
  RESEARCHER: "researcher",
  ARCHITECT: "architect",
  SPECIALIST: "specialist"
} as const;

export type MemberRole = (typeof MemberRole)[keyof typeof MemberRole];

export const Permission = {
  READ: "read",
  EDIT_CODE: "edit-code",
  EDIT_TESTS: "edit-tests",
  RUN_COMMANDS: "run-commands",
  RUN_APP: "run-app",
  WRITE_NOTES: "write-notes",
  ADD_CARDS: "add-cards"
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
  SKILL: "skill",
  COMMAND: "command",
  NONE: "none"
} as const;

export type BaseKind = (typeof BaseKind)[keyof typeof BaseKind];

export const MemberModel = {
  SONNET: "sonnet",
  OPUS: "opus",
  HAIKU: "haiku"
} as const;

/** What a member is built on: a catalog entry, a shell command, or nothing but its description. */
export const MemberBaseSchema = z.strictObject({
  kind: z.enum(BaseKind),
  ref: z.string().trim()
});

export type MemberBase = z.infer<typeof MemberBaseSchema>;

export const LimitsSchema = z.strictObject({
  model: z.enum(MemberModel),
  maxTurns: z.number().int().min(1, "Limit tur musi być dodatni"),
  timeoutMinutes: z.number().int().min(1, "Limit czasu musi być dodatni"),
  maxCostUsd: z.number().positive("Limit kosztu musi być dodatni")
});

export type Limits = z.infer<typeof LimitsSchema>;

export const DEFAULT_LIMITS: Limits = { model: "sonnet", maxTurns: 60, timeoutMinutes: 30, maxCostUsd: 5 };

/** Everything a member inherits: defaults, then its template, then the project. */
export const MemberSettingsSchema = LimitsSchema.extend({
  name: z.string().trim().min(1, "Podaj nazwę"),
  role: z.enum(MemberRole),
  description: z.string().trim(),
  base: MemberBaseSchema,
  removedPermissions: z.array(z.enum(Permission))
});

export type MemberSettings = z.infer<typeof MemberSettingsSchema>;

/** Only what differs from the level above; a missing key is inherited. */
export const MemberOverridesSchema = MemberSettingsSchema.partial();

export type MemberOverrides = z.infer<typeof MemberOverridesSchema>;

export const Origin = {
  DEFAULT: "default",
  TEMPLATE: "template",
  MEMBER: "member"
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
    name: "",
    role: MemberRole.DEVELOPER,
    description: "",
    base: { kind: BaseKind.NONE, ref: "" },
    removedPermissions: []
  };
  const levels = [
    { origin: Origin.MEMBER, values: overrides },
    { origin: Origin.TEMPLATE, values: template ?? {} },
    { origin: Origin.DEFAULT, values: defaults }
  ];
  const picked = SETTING_KEYS.map((key) => {
    const level = levels.find(({ values }) => values[key] !== undefined) ?? levels[2];
    return { key, value: level?.values[key], origin: level?.origin ?? Origin.DEFAULT };
  });
  return {
    settings: Object.fromEntries(picked.map(({ key, value }) => [key, value])) as MemberSettings,
    origins: Object.fromEntries(picked.map(({ key, origin }) => [key, origin])) as ResolvedMember["origins"]
  };
}

/** What is wrong with settings that are about to be used, in the user's words. */
export function settingsProblems(settings: MemberSettings): Array<string> {
  const { base, description, name, role, removedPermissions } = settings;
  const allowed = ROLE_PERMISSIONS[role];
  const { model, maxTurns, timeoutMinutes, maxCostUsd } = settings;
  const limitsValid = LimitsSchema.safeParse({ model, maxTurns, timeoutMinutes, maxCostUsd }).success;
  return [
    ...(limitsValid ? [] : ["Limity muszą być dodatnimi liczbami, a tury i minuty całkowitymi"]),
    ...(name === "" ? ["Podaj nazwę"] : []),
    ...(base.kind === BaseKind.NONE && description === "" ? ["Członek bez podstawy potrzebuje opisu"] : []),
    ...(base.kind !== BaseKind.NONE && base.ref === "" ? ["Wskaż podstawę"] : []),
    ...(removedPermissions.every((permission) => allowed.includes(permission))
      ? []
      : ["Można odebrać tylko uprawnienia, które daje rola"])
  ];
}

export function effectivePermissions(settings: Pick<MemberSettings, "role" | "removedPermissions">): Array<Permission> {
  return ROLE_PERMISSIONS[settings.role].filter((permission) => !settings.removedPermissions.includes(permission));
}

/** The whole project, or some of its modules. An empty list never means "everything". */
export const ScopeSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("project") }),
  z.strictObject({ kind: z.literal("modules"), paths: z.array(z.string().min(1)).min(1, "Wybierz moduł") })
]);

export type Scope = z.infer<typeof ScopeSchema>;

export function inScope(scope: Scope, modulePath: string): boolean {
  return scope.kind === "project" || scope.paths.includes(modulePath);
}

export const MemberInputSchema = z.strictObject({
  templateId: z.string().nullable(),
  overrides: MemberOverridesSchema.strict(),
  scope: ScopeSchema,
  enabled: z.boolean(),
  /** The developer who gets a module's tasks unless a task names another. */
  isDefault: z.boolean()
});

export type MemberInput = z.infer<typeof MemberInputSchema>;

export const MemberSchema = z.object({
  id: z.string(),
  projectId: z.string(),
  templateId: z.string().nullable(),
  overrides: MemberOverridesSchema,
  scope: ScopeSchema,
  enabled: z.boolean(),
  isDefault: z.boolean(),
  settings: MemberSettingsSchema,
  origins: z.record(z.string(), z.enum(Origin)),
  /** The base is an agent or skill that the catalog no longer has. */
  baseMissing: z.boolean(),
  /** Modules of the scope that the project no longer has. */
  missingModules: z.array(z.string()),
  versions: z.array(z.object({ version: z.number().int(), createdAt: z.iso.datetime() }))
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
