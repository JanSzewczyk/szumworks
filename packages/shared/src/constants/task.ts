import { TaskState } from "@szumworks/shared/types/task";

/** The columns of the board, in the order a task travels through them. Biome sorts the keys above. */
export const TASK_STATES: ReadonlyArray<TaskState> = [
  TaskState.IDEA,
  TaskState.READY,
  TaskState.DOING,
  TaskState.REVIEW,
  TaskState.BLOCKED,
  TaskState.DONE
];
