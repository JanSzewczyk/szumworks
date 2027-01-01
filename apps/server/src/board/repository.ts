import { randomUUID } from "node:crypto";
import { CheckKind } from "@szumworks/shared/check-kind";
import { categorizeServiceError, type Result, ServiceError, ServiceErrorCode } from "@szumworks/shared/service-error";
import { missingCriteria, type Task, type TaskInput, TaskState } from "@szumworks/shared/task";
import { and, asc, eq, ne } from "drizzle-orm";
import i18next from "i18next";

import type { AppDatabase } from "#db/client";
import { hasOpenRun } from "#db/open-runs";
import { modules, projects, runs, tasks } from "#db/schema";

type TaskRow = typeof tasks.$inferSelect;

function toTask(row: TaskRow): Task {
  return { ...row, createdAt: row.createdAt.toISOString(), updatedAt: row.updatedAt.toISOString() };
}

function notFound(): ServiceError {
  return new ServiceError(ServiceErrorCode.NOT_FOUND, i18next.t("errors:noTask"));
}

export type TaskRepository = ReturnType<typeof createTaskRepository>;

export function createTaskRepository(
  { orm }: AppDatabase,
  now: () => Date = () => new Date(),
  /** Told after every change, so the board hears of it at once. */
  onChange: () => void = () => {}
) {
  function row(id: string): TaskRow | undefined {
    return orm.select().from(tasks).where(eq(tasks.id, id)).get();
  }

  /** A module the project has since lost may stay on the task, so the task can still be edited. */
  function moduleRefusal(input: TaskInput, current?: TaskRow): ServiceError | null {
    const { modulePaths, projectId } = input;
    if (new Set(modulePaths).size !== modulePaths.length) {
      return new ServiceError(ServiceErrorCode.VALIDATION, i18next.t("errors:repeatedModules"));
    }
    const known = orm.select({ path: modules.path }).from(modules).where(eq(modules.projectId, projectId)).all();
    const allowed = new Set([
      ...known.map((module) => module.path),
      ...(current?.projectId === projectId ? current.modulePaths : [])
    ]);
    const unknown = modulePaths.filter((item) => !allowed.has(item));
    if (unknown.length === 0) return null;
    const message = i18next.t("errors:unknownModules", { paths: unknown.join(", ") });
    return new ServiceError(ServiceErrorCode.VALIDATION, message);
  }

  function refusal(input: TaskInput, current?: TaskRow): ServiceError | null {
    if (missingCriteria(input)) {
      return new ServiceError(ServiceErrorCode.VALIDATION, i18next.t("errors:criteriaRequired"));
    }
    const project = orm.select({ id: projects.id }).from(projects).where(eq(projects.id, input.projectId)).get();
    if (!project) return new ServiceError(ServiceErrorCode.NOT_FOUND, i18next.t("errors:noProject"));
    return moduleRefusal(input, current);
  }

  /** A security finding is never public, whatever the request says. */
  function localOnly(input: TaskInput, checkKind: CheckKind | null): boolean {
    return checkKind === CheckKind.SECURITY || input.localOnly;
  }

  function insert(input: TaskInput, checkKind: CheckKind | null): Result<Task> {
    try {
      const refused = refusal(input);
      if (refused) return [refused, null];
      const time = now();
      const values = {
        ...input,
        checkKind,
        createdAt: time,
        id: randomUUID(),
        localOnly: localOnly(input, checkKind),
        updatedAt: time
      };
      orm.insert(tasks).values(values).run();
      onChange();
      return [null, toTask(values)];
    } catch (error) {
      return [categorizeServiceError(error, "Create task"), null];
    }
  }

  return {
    create: (input: TaskInput): Result<Task> => insert(input, null),

    createFromCheck: (input: TaskInput, checkKind: CheckKind): Result<Task> => insert(input, checkKind),

    list(): Result<Array<Task>> {
      try {
        return [null, orm.select().from(tasks).orderBy(asc(tasks.createdAt)).all().map(toTask)];
      } catch (error) {
        return [categorizeServiceError(error, "List tasks"), null];
      }
    },

    /** Follows the task's run. Does nothing for a task that is gone. */
    move(id: string, state: TaskState): void {
      const { changes } = orm
        .update(tasks)
        .set({ state, updatedAt: now() })
        .where(and(eq(tasks.id, id), ne(tasks.state, state)))
        .run();
      if (changes > 0) onChange();
    },

    /**
     * The tasks a check has opened and that are not done, oldest first. Found by what opened them, so a
     * task moved back from done counts again.
     */
    openFromCheck(projectId: string, checkKind: CheckKind): Array<Task> {
      return orm
        .select()
        .from(tasks)
        .where(and(eq(tasks.projectId, projectId), eq(tasks.checkKind, checkKind), ne(tasks.state, TaskState.DONE)))
        .orderBy(asc(tasks.createdAt))
        .all()
        .map(toTask);
    },

    remove(id: string): Result<true> {
      try {
        if (hasOpenRun(orm, eq(runs.taskId, id))) {
          return [new ServiceError(ServiceErrorCode.ALREADY_EXISTS, i18next.t("errors:taskHasRun")), null];
        }
        const { changes } = orm.delete(tasks).where(eq(tasks.id, id)).run();
        if (changes > 0) onChange();
        return changes > 0 ? [null, true] : [notFound(), null];
      } catch (error) {
        return [categorizeServiceError(error, "Remove task"), null];
      }
    },

    update(id: string, input: TaskInput): Result<Task> {
      try {
        const current = row(id);
        if (!current) return [notFound(), null];
        const refused = refusal(input, current);
        if (refused) return [refused, null];
        if (current.checkKind && input.projectId !== current.projectId) {
          return [new ServiceError(ServiceErrorCode.VALIDATION, i18next.t("errors:guardTaskProject")), null];
        }
        const values = { ...input, localOnly: localOnly(input, current.checkKind), updatedAt: now() };
        orm.update(tasks).set(values).where(eq(tasks.id, id)).run();
        onChange();
        return [null, toTask({ ...current, ...values })];
      } catch (error) {
        return [categorizeServiceError(error, "Update task"), null];
      }
    }
  };
}
