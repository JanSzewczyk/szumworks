import { DEFAULT_INTERVALS } from "@szumworks/shared/constants/check";
import type { Check } from "@szumworks/shared/schemas/check";
import type { CheckKind } from "@szumworks/shared/types/check";

export function check(kind: CheckKind, values: Partial<Check> = {}): Check {
  return {
    enabled: true,
    intervalMinutes: DEFAULT_INTERVALS[kind],
    kind,
    lastRunAt: null,
    message: "",
    nextRunAt: null,
    outcome: null,
    projectId: "store",
    running: false,
    taskId: null,
    ...values
  };
}
