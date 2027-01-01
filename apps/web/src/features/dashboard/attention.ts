import {
  type Check,
  CheckKind,
  CheckOutcome,
  FolderState,
  type Project,
  ProjectStatus,
  type Task,
  TaskPriority,
  TaskState
} from "@szumworks/shared";

import { ui } from "~/i18n/index.ts";

type Reason = { key: string; text: string; urgent: boolean; taskId: string | null };

export type Attention = { project: Project; reasons: Array<Reason> };

function waitingLabel(state: TaskState): string | undefined {
  if (state === TaskState.REVIEW) return ui().dashboard.review;
  return state === TaskState.BLOCKED ? ui().dashboard.blocked : undefined;
}

function reasonsFor(project: Project, tasks: Array<Task>, checks: Array<Check>): Array<Reason> {
  const open = tasks.filter((task) => task.projectId === project.id && task.state !== TaskState.DONE);
  const fromTasks = open.flatMap((task) => {
    const waiting = waitingLabel(task.state);
    if (!waiting && !task.checkKind) return [];
    return [
      {
        key: task.id,
        taskId: task.id,
        text: waiting ? `${waiting}: ${task.title}` : task.title,
        urgent: task.priority === TaskPriority.HIGH
      }
    ];
  });
  /** The gate check's own task already says so. */
  const gateReported = open.some((task) => task.checkKind === CheckKind.GATE);
  const own = [
    ...(project.folderState === FolderState.MISSING ? [ui().dashboard.noFolder] : []),
    ...(project.status === ProjectStatus.NEEDS_FIX && !gateReported ? [ui().dashboard.gateFails] : [])
  ].map((text) => ({ key: text, taskId: null, text, urgent: true }));
  const unchecked = checks
    .filter((check) => check.projectId === project.id && check.enabled && check.outcome === CheckOutcome.UNKNOWN)
    .map((check) => ({
      key: check.kind,
      taskId: null,
      text: ui().dashboard.unchecked(ui().schedule.checks[check.kind], check.message),
      urgent: false
    }));
  return [...own, ...fromTasks, ...unchecked].sort((a, b) => Number(b.urgent) - Number(a.urgent));
}

/** Enabled projects that wait on you, the ones with something urgent first. */
export function attention(projects: Array<Project>, tasks: Array<Task>, checks: Array<Check>): Array<Attention> {
  return projects
    .filter((project) => project.enabled)
    .map((project) => ({ project, reasons: reasonsFor(project, tasks, checks) }))
    .filter(({ reasons }) => reasons.length > 0)
    .sort((a, b) => Number(b.reasons[0]?.urgent) - Number(a.reasons[0]?.urgent));
}
