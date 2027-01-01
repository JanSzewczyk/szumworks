import type { Task } from "@szumworks/shared/schemas/task";
import { TaskState } from "@szumworks/shared/types/task";

/** Parts of a feature in the order of its plan. */
export function slicesOf(featureId: string, tasks: Array<Task>): Array<Task> {
  return tasks.filter((task) => task.parentId === featureId).sort((a, b) => a.position - b.position);
}

export function doneCount(slices: Array<Task>): number {
  return slices.filter((slice) => slice.state === TaskState.DONE).length;
}

/** Numbers of the slices that have to be merged first. A removed one holds nothing back. */
export function slicesBefore({ dependsOn }: Task, slices: Array<Task>): Array<number> {
  const needed = new Set(dependsOn);
  return slices.filter((slice) => needed.has(slice.id)).map((slice) => slice.position);
}
