import { DEFAULT_LINES } from "@szumworks/shared/constants/project";
import type { WaitingTask } from "@szumworks/shared/schemas/factory";
import type { Project } from "@szumworks/shared/schemas/project";
import type { Routine } from "@szumworks/shared/schemas/routine";
import type { RunSummary } from "@szumworks/shared/schemas/run";
import type { Task } from "@szumworks/shared/schemas/task";

const AT = "2026-03-02T10:00:00.000Z";

export function runSummary({ title = "Filter invoices by date", ...values }: Partial<RunSummary> & { title?: string }) {
  const run: RunSummary = {
    baseCommit: "1111111",
    baseRef: "origin/main",
    branch: "szumworks/5a3133e0",
    ci: null,
    configVersionId: "config",
    costUsd: 0.42,
    createdAt: AT,
    crew: [],
    currentStep: null,
    durationMs: 90_000,
    failure: null,
    finishedAt: null,
    flow: "task",
    flowPlan: null,
    headCommit: "2222222",
    id: "run",
    isContained: false,
    isToolPatch: null,
    modulePath: null,
    modulePaths: [],
    projectId: "store",
    projectName: "store",
    prUrl: null,
    question: null,
    resumeAt: null,
    status: "running",
    task: {
      criteria: [],
      description: "",
      kind: "task",
      line: "features",
      localOnly: false,
      memberId: null,
      parentId: null,
      parts: [],
      title
    },
    taskId: "task",
    updatedAt: AT,
    workingIds: [],
    ...values
  };
  return run;
}

export function waitingTask(values: Partial<WaitingTask> = {}): WaitingTask {
  return {
    detail: "",
    priority: "medium",
    projectId: "store",
    reason: null,
    taskId: "waiting",
    title: "New page header",
    ...values
  };
}

export function routine(values: Partial<Routine> = {}): Routine {
  return {
    enabled: true,
    intervalDays: 7,
    kind: "dead-code",
    lastRunAt: null,
    memberId: null,
    message: "",
    nextRunAt: AT,
    projectId: "store",
    runId: null,
    ...values
  };
}

/** Only what the page reads of a project. */
export function project(values: Partial<Project> = {}): Project {
  return { enabled: true, id: "store", lines: DEFAULT_LINES, name: "store", ...values } as Project;
}

/** Only what the page reads of a task. */
export function task(values: Partial<Task>): Task {
  return { id: "task", line: "features", priority: "high", ...values } as Task;
}
