import type { GateStep } from "@szumworks/shared/schemas/project";
import { StepStatus } from "@szumworks/shared/types/project";

/** The command a running gate is at, counted from one. */
export function gateProgress(steps: Array<GateStep>): { current: number; total: number } {
  const done = steps.filter((step) => step.status !== StepStatus.PENDING && step.status !== StepStatus.RUNNING).length;
  return { current: Math.min(done + 1, steps.length), total: steps.length };
}
