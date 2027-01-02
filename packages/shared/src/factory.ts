import { LineKind } from "@szumworks/shared/project";
import i18next from "i18next";
import { z } from "zod";

const countError = { error: () => i18next.t("validation:factoryCount") };
const roundsError = { error: () => i18next.t("validation:factoryRounds") };
const budgetError = { error: () => i18next.t("validation:factoryBudget") };

const CountSchema = z.number(countError).int(countError).min(1, countError).max(20, countError);

export const FactoryLimitsSchema = z.strictObject({
  /** `null` until the user sets it. */
  dailyBudgetUsd: z.number(budgetError).positive(budgetError).nullable(),
  /** Rounds of fixes the factory does by itself before it asks the user. */
  maxFixRounds: z.number(roundsError).int(roundsError).min(0, roundsError).max(10, roundsError),
  /** Changes of one project that wait for the user, counted together with the ones under way. */
  maxReviewsPerProject: CountSchema,
  maxRuns: CountSchema,
  maxRunsPerProject: CountSchema
});

export type FactoryLimits = z.infer<typeof FactoryLimitsSchema>;

export const DEFAULT_FACTORY_LIMITS: FactoryLimits = {
  dailyBudgetUsd: null,
  maxFixRounds: 2,
  maxReviewsPerProject: 2,
  maxRuns: 2,
  maxRunsPerProject: 1
};

export const FactorySwitchSchema = z.strictObject({ enabled: z.boolean() });

export type FactorySwitch = z.infer<typeof FactorySwitchSchema>;

/** What the foreman serves in a project. The same switches as in the project's settings. */
export const ServiceSchema = z.strictObject({
  enabled: z.boolean(),
  lines: z.strictObject({
    [LineKind.MAINTENANCE]: z.boolean(),
    [LineKind.FEATURES]: z.boolean(),
    [LineKind.DISCOVERY]: z.boolean()
  })
});

export type Service = z.infer<typeof ServiceSchema>;

/** Why work does not start now. Codes, so the interface can say it in either language. */
export const HoldReason = {
  BUDGET: "budget",
  /** The run would work in a container, and Docker is not running. */
  CONTAINER: "container",
  FACTORY_OFF: "factory-off",
  GATE_NOT_GREEN: "gate-not-green",
  LINE_OFF: "line-off",
  PROJECT_OFF: "project-off",
  PROJECT_RUNS: "project-runs",
  /** The engine refused it for another reason, which `detail` gives. */
  REFUSED: "refused",
  REVIEWS: "reviews",
  RUNS: "runs",
  /** A slice waits until the ones before it are merged. */
  SLICE: "slice"
} as const;

export type HoldReason = (typeof HoldReason)[keyof typeof HoldReason];

/** A task in the Ready column that the foreman has not started. */
export const WaitingTaskSchema = z.object({
  detail: z.string(),
  projectId: z.string(),
  reason: z.enum(HoldReason).nullable(),
  taskId: z.string(),
  title: z.string()
});

export type WaitingTask = z.infer<typeof WaitingTaskSchema>;

export const FactoryStateSchema = z.object({
  /** Runs that work now or go on by themselves. */
  activeRuns: z.number().int(),
  enabled: z.boolean(),
  limits: FactoryLimitsSchema,
  /** Cost of today's finished sessions, by the local day. */
  spentTodayUsd: z.number(),
  /** A budget worked out of recorded costs, once there are enough of them. */
  suggestedBudgetUsd: z.number().nullable(),
  /** In the order the foreman takes them. */
  waiting: z.array(WaitingTaskSchema)
});

export type FactoryState = z.infer<typeof FactoryStateSchema>;
