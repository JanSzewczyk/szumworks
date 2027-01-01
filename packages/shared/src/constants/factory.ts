import type { FactoryLimits } from "@szumworks/shared/schemas/factory";

export const DEFAULT_FACTORY_LIMITS: FactoryLimits = {
  dailyBudgetUsd: null,
  maxFixRounds: 2,
  maxReviewsPerProject: 2,
  maxRuns: 2,
  maxRunsPerProject: 1
};
