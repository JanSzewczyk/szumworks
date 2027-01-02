import { getLogger } from "@logtape/logtape";
import type { Task } from "@szumworks/shared/schemas/task";
import { WorkOrderSchema } from "@szumworks/shared/schemas/work";
import type { CheckKind } from "@szumworks/shared/types/check";
import type { RoutineKind } from "@szumworks/shared/types/routine";
import { TaskKind, TaskState } from "@szumworks/shared/types/task";
import { WorkKind } from "@szumworks/shared/types/work";

import type { TaskRepository } from "#board/repository";
import type { AppDatabase } from "#db/client";
import type { RoutineRepository } from "#foreman/repository";
import { createSettingsStore } from "#system/settings-store";

const log = getLogger(["app", "work"]);

const ORDER_KEY = "work-order";

export function checkKey(projectId: string, kind: CheckKind): string {
  return `${WorkKind.CHECK}:${projectId}:${kind}`;
}

export function routineKey(projectId: string, kind: RoutineKind): string {
  return `${WorkKind.ROUTINE}:${projectId}:${kind}`;
}

const TASK_PREFIX = `${WorkKind.TASK}:`;

export function taskKey(id: string): string {
  return `${TASK_PREFIX}${id}`;
}

/** A feature is not handed out: its preparation is a conversation the user begins. Its slices are. */
export function isHandedOut({ kind, state }: Pick<Task, "kind" | "state">): boolean {
  return state === TaskState.READY && kind !== TaskKind.FEATURE;
}

export type WorkOrder = ReturnType<typeof createWorkOrder>;

/**
 * The part of the queue the user has put in order, for the foreman and the guard alike. It says only what goes first:
 * whether the work may start is not its decision. Nothing here throws, because the workers ask in the background.
 */
export function createWorkOrder(
  database: AppDatabase,
  { routines, tasks }: { routines: Pick<RoutineRepository, "due">; tasks: Pick<TaskRepository, "find"> }
) {
  const settings = createSettingsStore(database);

  /** Read every time: what was saved last counts, also for a look that is under way. */
  function keys(): Array<string> {
    try {
      const value = settings.read(ORDER_KEY);
      if (value === undefined) return [];
      const parsed = WorkOrderSchema.shape.keys.safeParse(value);
      if (parsed.success) return parsed.data;
      log.error("Read order of work failed, using the automatic one", { error: parsed.error });
    } catch (error) {
      log.error("Read order of work failed, using the automatic one", { error });
    }
    return [];
  }

  /** What is no longer true is removed for good, so work that comes back joins as new. */
  function keepOnly(isKept: (key: string) => boolean): void {
    try {
      const saved = keys();
      const kept = saved.filter(isKept);
      if (kept.length < saved.length) settings.write(ORDER_KEY, kept);
    } catch (error) {
      log.error("Update order of work failed", { error });
    }
  }

  return {
    /** The fixed work first, in its order, then the rest as it came. */
    arrange<T>(items: ReadonlyArray<T>, keyOf: (item: T) => string): Array<T> {
      const places = new Map(keys().map((key, index) => [key, index]));
      function placeOf(item: T): number {
        return places.get(keyOf(item)) ?? places.size;
      }
      return items.toSorted((a, b) => placeOf(a) - placeOf(b));
    },

    /** Forgets tasks that left the Ready column and recurring work whose time is not now. */
    forgetGone(): void {
      if (keys().length === 0) return;
      keepOnly((key) => {
        if (key.startsWith(TASK_PREFIX)) {
          const task = tasks.find(key.slice(TASK_PREFIX.length));
          return task !== null && isHandedOut(task);
        }
        if (!key.startsWith(`${WorkKind.ROUTINE}:`)) return true;
        return routines.due().some(({ kind, projectId }) => routineKey(projectId, kind) === key);
      });
    },

    /**
     * Forgets the checks that do not wait. For the end of a look of the guard only: after a restart its queue is
     * empty until then, and the order has to survive that.
     */
    keepChecks(waiting: ReadonlySet<string>): void {
      keepOnly((key) => !key.startsWith(`${WorkKind.CHECK}:`) || waiting.has(key));
    },

    keys,

    /** Work that starts gives its place up. Otherwise a check that repeats would go first for ever. */
    release: (key: string): void => keepOnly((saved) => saved !== key),

    /** Replaces the whole list. Throws. */
    save: (fixed: ReadonlyArray<string>): void => settings.write(ORDER_KEY, fixed)
  };
}
