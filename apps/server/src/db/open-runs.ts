import { RunStatus } from "@szumworks/shared/types/run";
import { isRunOpen } from "@szumworks/shared/utils/run-status";
import { and, inArray, type SQL } from "drizzle-orm";
import type { AppDatabase } from "#db/client";
import { runs } from "#db/schema";

export const OPEN_STATUSES = Object.values(RunStatus).filter(isRunOpen);

/** Whether a run that still holds its task, checkout and branch matches. */
export function hasOpenRun(orm: AppDatabase["orm"], where: SQL): boolean {
  return (
    orm
      .select({ id: runs.id })
      .from(runs)
      .where(and(where, inArray(runs.status, OPEN_STATUSES)))
      .get() !== undefined
  );
}
