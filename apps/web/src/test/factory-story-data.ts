import { DEFAULT_FACTORY_LIMITS } from "@szumworks/shared/constants/factory";
import type { FactoryState } from "@szumworks/shared/schemas/factory";

export function factoryState(values: Partial<FactoryState> = {}): FactoryState {
  return {
    activeRunIds: [],
    enabled: true,
    limits: DEFAULT_FACTORY_LIMITS,
    spentTodayUsd: 0.42,
    suggestedBudgetUsd: null,
    waiting: [],
    ...values
  };
}
