import { randomUUID } from "node:crypto";
import { CheckKind } from "@szumworks/shared/check-kind";
import { categorizeServiceError, type Result, ServiceError, ServiceErrorCode } from "@szumworks/shared/service-error";
import { missingCriteria, type Task, type TaskInput, TaskState } from "@szumworks/shared/task";
import { and, asc, eq, ne } from "drizzle-orm";
import i18next from "i18next";

import type { AppDatabase } from "#db/client";
import { projects, tasks } from "#db/schema";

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

  function refusal(input: TaskInput): ServiceError | null {
    if (missingCriteria(input)) {
      return new ServiceError(ServiceErrorCode.VALIDATION, i18next.t("errors:criteriaRequired"));
    }
    const project = orm.select({ id: projects.id }).from(projects).where(eq(projects.id, input.projectId)).get();
    return project ? null : new ServiceError(ServiceErrorCode.NOT_FOUND, i18next.t("errors:noProject"));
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
        const refused = refusal(input);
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
