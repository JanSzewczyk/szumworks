import { HoldReason } from "@szumworks/shared/types/factory";
import { LineKind } from "@szumworks/shared/types/project";
import { TaskPriority } from "@szumworks/shared/types/task";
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

/** A task in the Ready column that the foreman has not started. */
export const WaitingTaskSchema = z.object({
  detail: z.string(),
  priority: z.enum(TaskPriority),
  projectId: z.string(),
  reason: z.enum(HoldReason).nullable(),
  taskId: z.string(),
  title: z.string()
});

export type WaitingTask = z.infer<typeof WaitingTaskSchema>;

export const FactoryStateSchema = z.object({
  /** Runs that take a place: they work now or go on by themselves. */
  activeRunIds: z.array(z.string()),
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
