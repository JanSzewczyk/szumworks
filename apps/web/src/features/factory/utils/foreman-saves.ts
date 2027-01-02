import { LineKind } from "@szumworks/shared/types/project";
import { RoutineKind } from "@szumworks/shared/types/routine";
import { lineOfRoutine } from "@szumworks/shared/utils/routine";

import type { ForemanProjectValues, ForemanSave } from "../schemas/foreman-project-values";

/**
 * What differs from what is saved, in the order to send it. The foreman looks for work after every request, so the
 * recurring work of a line that is being switched on goes before the line, and the rest after it: otherwise what was
 * just switched off could still start.
 */
export function foremanSaves(saved: ForemanProjectValues, typed: ForemanProjectValues): Array<ForemanSave> {
  const lines = Object.values(LineKind).filter((kind) => typed.lines[kind] !== saved.lines[kind]);
  const routines = Object.values(RoutineKind).filter((kind) => {
    const before = saved.routines[kind];
    const after = typed.routines[kind];
    return (
      after.enabled !== before.enabled ||
      after.intervalDays !== before.intervalDays ||
      after.memberId !== before.memberId
    );
  });

  function isLineStarting(kind: RoutineKind): boolean {
    const line = lineOfRoutine(kind);
    return lines.includes(line) && typed.lines[line];
  }

  function save(kind: RoutineKind): ForemanSave {
    return { key: kind, settings: typed.routines[kind] };
  }

  return [
    ...routines.filter(isLineStarting).map(save),
    ...(lines.length > 0
      ? [{ key: "lines" as const, lines: Object.fromEntries(lines.map((kind) => [kind, typed.lines[kind]])) }]
      : []),
    ...routines.filter((kind) => !isLineStarting(kind)).map(save)
  ];
}

/** What is saved after one of the requests succeeded. */
export function withSave(saved: ForemanProjectValues, save: ForemanSave): ForemanProjectValues {
  return save.key === "lines"
    ? { ...saved, lines: { ...saved.lines, ...save.lines } }
    : { ...saved, routines: { ...saved.routines, [save.key]: save.settings } };
}
