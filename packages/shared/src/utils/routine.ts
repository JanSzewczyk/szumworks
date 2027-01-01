import { LineKind } from "@szumworks/shared/types/project";
import { RoutineKind } from "@szumworks/shared/types/routine";

/** The line a routine belongs to, whose switch it obeys. */
export function lineOfRoutine(kind: RoutineKind): LineKind {
  return kind === RoutineKind.DISCOVERY ? LineKind.DISCOVERY : LineKind.MAINTENANCE;
}
