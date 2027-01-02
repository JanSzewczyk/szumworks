import { DEFAULT_FACTORY_LIMITS, type FactoryState } from "@szumworks/shared/factory";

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
