import { RunFlow } from "@szumworks/shared/types/flow";
import { LineKind } from "@szumworks/shared/types/project";

/**
 * What kind of change a run makes, which is what trust is given to: the routine that prepared it, or the line of the
 * board its task was on.
 */
export const ChangeClass = {
  DEPENDENCIES: RunFlow.DEPENDENCIES,
  /** What level 2 is given to, told from the diff and not from the routine that made it. */
  DEV_TOOLS: RunFlow.DEV_TOOLS,
  DISCOVERY: LineKind.DISCOVERY,
  FEATURES: LineKind.FEATURES,
  MAINTENANCE: LineKind.MAINTENANCE
} as const;

export type ChangeClass = (typeof ChangeClass)[keyof typeof ChangeClass];
