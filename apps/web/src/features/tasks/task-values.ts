import { LineKind, type Project, type Task, type TaskInput, TaskPriority, TaskState } from "@szumworks/shared";

/** One criterion per line; list markers typed out of habit are not part of it. */
export function criteriaFrom(text: string): Array<string> {
  return text
    .split("\n")
    .map((line) => line.replace(/^\s*(?:[-*]\s+(?:\[[ x]?\]\s*)?)?/, "").trim())
    .filter(Boolean);
}

export function newTask(projectId: string): TaskInput {
  return {
    criteria: [],
    description: "",
    line: LineKind.MAINTENANCE,
    localOnly: false,
    modulePaths: [],
    priority: TaskPriority.MEDIUM,
    projectId,
    state: TaskState.IDEA,
    title: ""
  };
}

export function asInput({ checkKind, createdAt, id, updatedAt, ...input }: Task): TaskInput {
  return input;
}

export type TaskFilters = { projectId: string; modulePath: string; line: string; priority: string };

export const ALL = "all";

export const NO_FILTERS: TaskFilters = { line: ALL, modulePath: ALL, priority: ALL, projectId: ALL };

/** A task for the whole project matches every module of it. */
export function matches(task: Task, { projectId, modulePath, line, priority }: TaskFilters): boolean {
  return (
    (projectId === ALL || task.projectId === projectId) &&
    (modulePath === ALL || task.modulePaths.length === 0 || task.modulePaths.includes(modulePath)) &&
    (line === ALL || task.line === line) &&
    (priority === ALL || task.priority === priority)
  );
}

/** Modules of the task that the project no longer has are dropped when it is saved. */
export function knownModules(paths: Array<string>, project: Project | undefined): Array<string> {
  return paths.filter((path) => project?.modules.some((module) => module.path === path));
}
