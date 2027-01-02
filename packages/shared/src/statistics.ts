import { ConfigChangeSchema } from "@szumworks/shared/config-change";
import { RunFlow, RunStepKind } from "@szumworks/shared/flow";
import { LineKind } from "@szumworks/shared/project";
import { FailureCode, RunStatus } from "@szumworks/shared/run";
import { z } from "zod";

/** The period as a number of days back from now; without it everything counts. */
export const STATISTICS_PERIODS = [30, 90, 365] as const;

export const StatisticsFilterSchema = z.object({
  configVersionId: z.string().optional(),
  days: z.coerce.number().int().positive().optional(),
  flow: z.enum(RunFlow).optional(),
  line: z.enum(LineKind).optional(),
  memberId: z.string().optional(),
  model: z.string().optional(),
  modulePath: z.string().optional(),
  projectId: z.string().optional()
});

export type StatisticsFilter = z.infer<typeof StatisticsFilterSchema>;

const IdsSchema = z.array(z.string());

/** How many of some runs something is true of. Both are lists of runs, so the number can be looked into. */
export const ShareSchema = z.object({ hits: IdsSchema, runs: IdsSchema });

export type Share = z.infer<typeof ShareSchema>;

/** A mean over some runs; `null` when there is nothing to divide by. */
export const MeanSchema = z.object({ runs: IdsSchema, value: z.number().nullable() });

export type Mean = z.infer<typeof MeanSchema>;

/** From 0 to 1, or `null` without a single run. */
export function rateOf({ hits, runs }: Share): number | null {
  return runs.length === 0 ? null : hits.length / runs.length;
}

/**
 * What kind of change a run makes, which is what trust is given to: the routine that prepared it, or the line of the
 * board its task was on.
 */
export const ChangeClass = {
  DEPENDENCIES: RunFlow.DEPENDENCIES,
  /** What level 2 is given to, told from the diff and not from the routine that made it. */
  DEV_TOOLS: RunFlow.DEV_TOOLS,
  DISCOVERY: LineKind.DISCOVERY,
  FEATURES: LineKind.FEATURES,
  MAINTENANCE: LineKind.MAINTENANCE
} as const;

export type ChangeClass = (typeof ChangeClass)[keyof typeof ChangeClass];

const WhoSchema = z.object({ memberId: z.string(), model: z.string().nullable(), name: z.string() });

export const MemberFixesSchema = WhoSchema.extend({
  /** Changes of the member that went back at least once. */
  fixed: ShareSchema,
  notes: MeanSchema,
  rounds: MeanSchema
});

export type MemberFixes = z.infer<typeof MemberFixesSchema>;

export const FlowCostSchema = z.object({
  approved: ShareSchema,
  costUsd: MeanSchema,
  durationMs: MeanSchema,
  flow: z.enum(RunFlow)
});

export type FlowCost = z.infer<typeof FlowCostSchema>;

/** A run the user stopped has no failure of its own. */
export const STOPPED_BY_USER = "stopped";

export const StopSchema = z.object({
  kind: z.enum(RunStepKind),
  reason: z.union([z.enum(FailureCode), z.literal(STOPPED_BY_USER)]),
  runs: IdsSchema
});

export type Stop = z.infer<typeof StopSchema>;

export const ResultsSchema = z.object({
  approved: ShareSchema,
  costUsd: MeanSchema,
  rounds: MeanSchema,
  withoutFixes: ShareSchema
});

export type Results = z.infer<typeof ResultsSchema>;

export const ConfigStepSchema = z.object({
  after: ResultsSchema,
  at: z.iso.datetime(),
  before: ResultsSchema,
  changes: z.array(ConfigChangeSchema),
  configVersionId: z.string(),
  flow: z.enum(RunFlow),
  projectName: z.string()
});

export type ConfigStep = z.infer<typeof ConfigStepSchema>;

export const ReviewerTrustSchema = WhoSchema.extend({
  /** Changes the reviewer let through that the user then sent back or discarded. */
  overruled: ShareSchema
});

export type ReviewerTrust = z.infer<typeof ReviewerTrustSchema>;

const PlaceSchema = z.object({
  changeClass: z.enum(ChangeClass),
  projectId: z.string(),
  projectName: z.string()
});

export const AttentionSchema = PlaceSchema.extend({
  reviewMs: MeanSchema,
  waitingMs: MeanSchema,
  /** Approved as it was first shown: nothing sent back, no open objection, nothing changed by hand before merging. */
  withoutFixes: ShareSchema
});

export type Attention = z.infer<typeof AttentionSchema>;

export const QualitySchema = PlaceSchema.extend({
  bugs: ShareSchema,
  ciFailed: ShareSchema,
  reverted: ShareSchema
});

export type Quality = z.infer<typeof QualitySchema>;

export const CountedRunSchema = z.object({
  costUsd: z.number(),
  createdAt: z.iso.datetime(),
  projectName: z.string(),
  status: z.enum(RunStatus),
  title: z.string()
});

export type CountedRun = z.infer<typeof CountedRunSchema>;

const OptionSchema = z.object({ label: z.string(), value: z.string() });

export const StatisticsSchema = z.object({
  attention: z.array(AttentionSchema),
  configs: z.array(ConfigStepSchema),
  fixes: z.array(MemberFixesSchema),
  flows: z.array(FlowCostSchema),
  /** What there is to filter by, whatever is filtered now. */
  options: z.object({
    configs: z.array(OptionSchema),
    members: z.array(OptionSchema),
    models: z.array(OptionSchema),
    modules: z.array(OptionSchema),
    projects: z.array(OptionSchema)
  }),
  quality: z.array(QualitySchema),
  reviewers: z.array(ReviewerTrustSchema),
  /** Every run that one of the numbers counts. */
  runs: z.record(z.string(), CountedRunSchema),
  stops: z.array(StopSchema),
  /** Runs that match the filters. */
  total: z.number().int()
});

export type Statistics = z.infer<typeof StatisticsSchema>;

/** Remarks that say nearly the same, under the words of the latest one. */
export const CommonNoteSchema = z.object({ runs: IdsSchema, text: z.string() });

export type CommonNote = z.infer<typeof CommonNoteSchema>;

export const MemberVersionStatisticsSchema = ResultsSchema.extend({
  notes: z.array(CommonNoteSchema),
  runs: IdsSchema,
  version: z.number().int()
});

export type MemberVersionStatistics = z.infer<typeof MemberVersionStatisticsSchema>;

export const MemberStatisticsSchema = z.object({
  /** Newest first. */
  recent: IdsSchema,
  runs: z.record(z.string(), CountedRunSchema),
  /** Newest first; only versions that have worked. */
  versions: z.array(MemberVersionStatisticsSchema)
});

export type MemberStatistics = z.infer<typeof MemberStatisticsSchema>;
