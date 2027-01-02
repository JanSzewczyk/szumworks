import { BaseKind, BuiltinAgent, MemberModel, MemberRole, Origin, Permission } from "@szumworks/shared/types/team";
import i18next from "i18next";
import { z } from "zod";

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

/** The whole project, or some of its modules. An empty list never means "everything". */
export const ScopeSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("project") }),
  z.strictObject({
    kind: z.literal("modules"),
    paths: z.array(z.string().min(1)).min(1, { error: () => i18next.t("validation:chooseModule") })
  })
]);

export type Scope = z.infer<typeof ScopeSchema>;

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
  /** Set for an agent that is always there: it can be edited, not removed. */
  builtin: z.enum(BuiltinAgent).nullable(),
  id: z.string(),
  settings: TemplateInputSchema,
  /** The members that use it, each with its project. */
  usedIn: z.array(z.object({ memberId: z.string(), projectId: z.string(), projectName: z.string() }))
});

export type Template = z.infer<typeof TemplateSchema>;

export const TemplateListSchema = z.array(TemplateSchema);
