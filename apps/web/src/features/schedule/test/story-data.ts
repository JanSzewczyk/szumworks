import { DEFAULT_INTERVALS } from "@szumworks/shared/constants/check";
import { DEFAULT_ROUTINE_DAYS } from "@szumworks/shared/constants/routine";
import type { Check } from "@szumworks/shared/schemas/check";
import type { Routine } from "@szumworks/shared/schemas/routine";
import type { Member } from "@szumworks/shared/schemas/team";
import type { CheckKind } from "@szumworks/shared/types/check";
import type { RoutineKind } from "@szumworks/shared/types/routine";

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
    runningSince: null,
    taskId: null,
    ...values
  };
}

export function routine(kind: RoutineKind, values: Partial<Routine> = {}): Routine {
  return {
    enabled: false,
    intervalDays: DEFAULT_ROUTINE_DAYS[kind],
    kind,
    lastRunAt: null,
    memberId: null,
    message: "",
    nextRunAt: null,
    projectId: "store",
    runId: null,
    ...values
  };
}

export function member(id: string, name: string, role: Member["settings"]["role"]): Member {
  return {
    baseMissing: false,
    enabled: true,
    id,
    isDefault: false,
    missingModules: [],
    origins: {},
    overrides: {},
    projectId: "store",
    scope: { kind: "project" },
    settings: {
      base: { kind: "none", ref: "" },
      description: "",
      maxCostUsd: 5,
      maxTurns: 60,
      model: "sonnet",
      name,
      removedPermissions: [],
      role,
      timeoutMinutes: 30
    },
    templateId: null,
    versions: []
  };
}
