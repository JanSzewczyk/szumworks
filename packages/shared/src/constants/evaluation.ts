import { RunFlow } from "@szumworks/shared/types/flow";

/** Flows a saved case can go through. */
export const EVALUATED_FLOWS = [RunFlow.TASK, RunFlow.MODULES] as const;

export const MAX_TRIALS = 10;

export const MAX_VARIANTS = 4;
