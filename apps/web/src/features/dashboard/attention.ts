import { type Check, CheckOutcome } from "@szumworks/shared/check";
import { CheckKind } from "@szumworks/shared/check-kind";
import { FolderState, type Project, ProjectStatus } from "@szumworks/shared/project";
import { type Task, TaskPriority, TaskState } from "@szumworks/shared/task";
import i18next from "i18next";

type Reason = { key: string; text: string; urgent: boolean; taskId: string | null };

export type Attention = { project: Project; reasons: Array<Reason> };

function waitingLabel(state: TaskState): string | undefined {
  if (state === TaskState.REVIEW) return i18next.t("dashboard:review");
  return state === TaskState.BLOCKED ? i18next.t("dashboard:blocked") : undefined;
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
    ...(project.folderState === FolderState.MISSING ? [i18next.t("dashboard:noFolder")] : []),
    ...(project.status === ProjectStatus.NEEDS_FIX && !gateReported ? [i18next.t("dashboard:gateFails")] : [])
  ].map((text) => ({ key: text, taskId: null, text, urgent: true }));
  const unchecked = checks
    .filter((check) => check.projectId === project.id && check.enabled && check.outcome === CheckOutcome.UNKNOWN)
    .map((check) => ({
      key: check.kind,
      taskId: null,
      text: i18next.t("dashboard:unchecked", {
        check: i18next.t(`schedule:checks.${check.kind}`),
        message: check.message
      }),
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
