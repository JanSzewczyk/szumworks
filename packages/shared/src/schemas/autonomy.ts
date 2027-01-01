import { AutonomyCondition, LoweredReason } from "@szumworks/shared/types/autonomy";
import { CiState } from "@szumworks/shared/types/run";
import i18next from "i18next";
import { z } from "zod";

/**
 * Level 2: the factory approves and merges a change by itself. It is given to one class of change in one project,
 * never to a line, so the levels of a project's lines end at 1.
 */

const countError = { error: () => i18next.t("validation:autonomyCount") };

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
