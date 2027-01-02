import type { WorkItem } from "@szumworks/shared/schemas/work";

/** A task in the queue of the foreman. */
export function workItem(values: Partial<WorkItem> = {}): WorkItem {
  return {
    agent: "foreman",
    checkKind: null,
    detail: "",
    isPinned: false,
    key: `task:${values.taskId ?? "waiting"}`,
    kind: "task",
    plannedAt: null,
    priority: "medium",
    projectId: "store",
    reason: null,
    runId: null,
    runStatus: null,
    startedAt: null,
    state: "queued",
    step: null,
    taskId: "waiting",
    title: "New page header",
    ...values
  };
}
