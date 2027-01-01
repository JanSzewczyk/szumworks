import type { Project } from "@szumworks/shared/schemas/project";
import { type Task, type TaskInput, TaskInputSchema } from "@szumworks/shared/schemas/task";
import { LineKind } from "@szumworks/shared/types/project";
import { TaskKind, TaskPriority, TaskState } from "@szumworks/shared/types/task";
import { criteriaFrom, missingCriteria } from "@szumworks/shared/utils/task-criteria";
import i18next from "i18next";
import type { Resolver } from "react-hook-form";

import { fieldErrors, type Issue } from "~/components/form-errors";

export function newTask(projectId: string): TaskInput {
  return {
    criteria: [],
    description: "",
    kind: TaskKind.TASK,
    line: LineKind.MAINTENANCE,
    localOnly: false,
    memberId: null,
    modulePaths: [],
    priority: TaskPriority.MEDIUM,
    projectId,
    state: TaskState.IDEA,
    title: ""
  };
}

/** The form keeps the criteria as the text the user types, one per line. */
export type TaskFields = Omit<TaskInput, "criteria"> & { criteria: string };

export function toFields({ criteria, ...input }: TaskInput): TaskFields {
  return { ...input, criteria: criteria.join("\n") };
}

export function toTaskInput(fields: TaskFields, project: Project | undefined): TaskInput {
  return {
    ...fields,
    criteria: criteriaFrom(fields.criteria),
    modulePaths: knownModules(fields.modulePaths, project)
  };
}

export function taskResolver(projects: Array<Project>): Resolver<TaskFields, unknown, TaskInput> {
  return (fields) => {
    const input = toTaskInput(
      fields,
      projects.find((project) => project.id === fields.projectId)
    );
    const parsed = TaskInputSchema.safeParse(input);
    const issues: Array<Issue> = (parsed.error?.issues ?? []).map((issue) => ({
      field: String(issue.path[0]),
      message: issue.message
    }));
    if (missingCriteria(input)) issues.push({ field: "criteria", message: i18next.t("tasks:criteriaMissing") });
    return parsed.success && issues.length === 0
      ? { errors: {}, values: parsed.data }
      : { errors: fieldErrors<TaskFields>(issues), values: {} };
  };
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
function knownModules(paths: Array<string>, project: Project | undefined): Array<string> {
  return paths.filter((path) => project?.modules.some((module) => module.path === path));
}
