import type { Task, TaskInput } from "@szumworks/shared/schemas/task";

/** What can be saved of a task, without what the server keeps about it. */
export function inputOf(task: Task): TaskInput {
  const { checkKind, createdAt, dependsOn, id, parentId, parts, position, updatedAt, ...input } = task;
  return input;
}
