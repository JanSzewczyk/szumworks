import { CHECK_KINDS } from "@szumworks/shared/constants/check";

import type { GuardProjectValues, GuardSave } from "../schemas/guard-project-values";

/** What differs from what is saved, in the order on screen. */
export function guardSaves(saved: GuardProjectValues, typed: GuardProjectValues): Array<GuardSave> {
  return CHECK_KINDS.filter((kind) => {
    const before = saved.checks[kind];
    const after = typed.checks[kind];
    return after.enabled !== before.enabled || after.intervalMinutes !== before.intervalMinutes;
  }).map((kind) => ({ key: kind, settings: typed.checks[kind] }));
}

/** What is saved after one of the requests succeeded. */
export function withSave(saved: GuardProjectValues, { key, settings }: GuardSave): GuardProjectValues {
  return { checks: { ...saved.checks, [key]: settings } };
}
