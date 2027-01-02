import { CiState } from "@szumworks/shared/run";
import i18next from "i18next";
import { z } from "zod";

/**
 * Level 2: the factory approves and merges a change by itself. It is given to one class of change in one project,
 * never to a line, so the levels of a project's lines end at 1.
 */

const countError = { error: () => i18next.t("validation:autonomyCount") };

/** Changes of the class the user has to approve in a row, without fixes, before the switch works. */
export const DEFAULT_REQUIRED = 20;

export const AutonomyCondition = {
  /** Enough changes in a row approved by the user without fixes. */
  APPROVALS: "approvals",
  /** The project's own checks are green on the main branch. */
  GATE: "gate",
  /** CI of the main branch is green. None at all is not green. */
  MAIN_CI: "main-ci",
  /** What the last automatic merge led to is known, and it was good. */
  PREVIOUS: "previous",
  /** The main branch takes a change only from a pull request with required checks. */
  PROTECTION: "protection"
} as const;

export type AutonomyCondition = (typeof AutonomyCondition)[keyof typeof AutonomyCondition];

/** In the order they are shown. */
export const AUTONOMY_CONDITIONS: ReadonlyArray<AutonomyCondition> = [
  AutonomyCondition.APPROVALS,
  AutonomyCondition.PROTECTION,
  AutonomyCondition.GATE,
  AutonomyCondition.MAIN_CI,
  AutonomyCondition.PREVIOUS
];

/** What else has to hold for one change, right before it is merged. */
export const MergeCheck = {
  /** CI is green on the commit that is merged. */
  CI: "ci",
  /** Only patch versions of development tools, and only in the dependency files. */
  CLASS: "class",
  /** The pull request still ends with the commit that was checked. */
  COMMIT: "commit",
  /** The gate was green on exactly this content. */
  GATE: "change-gate",
  /** Nothing else has been merged since the change was checked. */
  MAIN_MOVED: "main-moved",
  /** A member judged the change and had no objection. */
  REVIEW: "review"
} as const;

export type MergeCheck = (typeof MergeCheck)[keyof typeof MergeCheck];

export const ConditionStateSchema = z.object({
  condition: z.enum(AutonomyCondition),
  isMet: z.boolean(),
  /** Why, in the user's words. */
  text: z.string()
});

export type ConditionState = z.infer<typeof ConditionStateSchema>;

/** One package that got a new patch version. */
export const ToolPatchSchema = z.object({ from: z.string(), name: z.string(), to: z.string() });

export type ToolPatch = z.infer<typeof ToolPatchSchema>;

/** Everything an automatic merge was decided on, kept with it. */
export const MergeFactsSchema = z.object({
  approvals: z.number().int(),
  baseCommit: z.string(),
  ci: z.enum(CiState),
  commit: z.string(),
  files: z.array(z.string()),
  gateCommands: z.array(z.string()),
  mainCi: z.enum(CiState),
  packages: z.array(ToolPatchSchema),
  protection: z.string(),
  required: z.number().int()
});

export type MergeFacts = z.infer<typeof MergeFactsSchema>;

export const AutomaticMergeSchema = z.object({
  facts: MergeFactsSchema,
  mergedAt: z.iso.datetime(),
  projectId: z.string(),
  projectName: z.string(),
  runId: z.string(),
  title: z.string()
});

export type AutomaticMerge = z.infer<typeof AutomaticMergeSchema>;

export const LoweredReason = {
  BUG: "bug",
  /** The main branch turned red on the merge. */
  CI_RED: "ci-red",
  REVERTED: "reverted"
} as const;

export type LoweredReason = (typeof LoweredReason)[keyof typeof LoweredReason];

export const ProjectAutonomySchema = z.object({
  /** In a row, and since the level was last lowered. */
  approvals: z.number().int(),
  conditions: z.array(ConditionStateSchema),
  isEnabled: z.boolean(),
  lowered: z.object({ at: z.iso.datetime(), reason: z.enum(LoweredReason), runId: z.string() }).nullable(),
  projectId: z.string(),
  projectName: z.string(),
  required: z.number().int()
});

export type ProjectAutonomy = z.infer<typeof ProjectAutonomySchema>;

export const AutonomySchema = z.object({
  /** The one switch over all projects. Off stops every automatic merge at once. */
  isAllowed: z.boolean(),
  merges: z.array(AutomaticMergeSchema),
  projects: z.array(ProjectAutonomySchema)
});

export type Autonomy = z.infer<typeof AutonomySchema>;

export const AutonomySwitchSchema = z.strictObject({ isAllowed: z.boolean() });

export const ProjectAutonomyInputSchema = z.strictObject({
  isEnabled: z.boolean(),
  required: z.number(countError).int(countError).min(1, countError).max(200, countError)
});

export type ProjectAutonomyInput = z.infer<typeof ProjectAutonomyInputSchema>;
