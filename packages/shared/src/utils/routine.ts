import type { RunFlow } from "@szumworks/shared/types/flow";
import { LineKind } from "@szumworks/shared/types/project";
import { RoutineKind } from "@szumworks/shared/types/routine";

/** The line a routine belongs to, whose switch it obeys. */
export function lineOfRoutine(kind: RoutineKind): LineKind {
  return kind === RoutineKind.DISCOVERY ? LineKind.DISCOVERY : LineKind.MAINTENANCE;
}

/** Whether a run comes from recurring work and not from a task of the board. */
export function isRoutine(flow: RunFlow): flow is RoutineKind {
  return Object.values<RunFlow>(RoutineKind).includes(flow);
}
