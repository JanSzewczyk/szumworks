import { ApiPath } from "@szumworks/shared/constants/api";
import type { Result } from "@szumworks/shared/lib/service-error";
import { type Task, type TaskInput, TaskListSchema, TaskSchema } from "@szumworks/shared/schemas/task";

import { request } from "~/lib/request";

function taskPath(id: string): string {
  return `${ApiPath.TASKS}/${encodeURIComponent(id)}`;
}

export function listTasks(signal?: AbortSignal): Promise<Result<Array<Task>>> {
  return request("Tasks", ApiPath.TASKS, (body) => TaskListSchema.parse(body), { signal });
}

export function createTask(input: TaskInput): Promise<Result<Task>> {
  return request("Task", ApiPath.TASKS, (body) => TaskSchema.parse(body), { body: input, method: "POST" });
}

/** `seen` is when the edited version was last changed; a newer one is not overwritten. */
export function updateTask(id: string, input: TaskInput, seen: string): Promise<Result<Task>> {
  const path = `${taskPath(id)}?seen=${encodeURIComponent(seen)}`;
  return request("Task", path, (body) => TaskSchema.parse(body), { body: input, method: "PUT" });
}

export function removeTask(id: string): Promise<Result<unknown>> {
  return request("Task", taskPath(id), (body) => body, { method: "DELETE" });
}
