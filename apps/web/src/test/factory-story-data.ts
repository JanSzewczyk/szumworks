import { DEFAULT_FACTORY_LIMITS } from "@szumworks/shared/constants/factory";
import type { FactoryState } from "@szumworks/shared/schemas/factory";

export function factoryState(values: Partial<FactoryState> = {}): FactoryState {
  return {
    activeRuns: 0,
    enabled: true,
    limits: DEFAULT_FACTORY_LIMITS,
    spentTodayUsd: 0.42,
    suggestedBudgetUsd: null,
    waiting: [],
    ...values
  };
}
