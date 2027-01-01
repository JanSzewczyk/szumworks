import { AutonomyCondition } from "@szumworks/shared/types/autonomy";

/** Changes of the class the user has to approve in a row, without fixes, before the switch works. */
export const DEFAULT_REQUIRED = 20;

/** In the order they are shown. */
export const AUTONOMY_CONDITIONS: ReadonlyArray<AutonomyCondition> = [
  AutonomyCondition.APPROVALS,
  AutonomyCondition.PROTECTION,
  AutonomyCondition.GATE,
  AutonomyCondition.MAIN_CI,
  AutonomyCondition.PREVIOUS
];
