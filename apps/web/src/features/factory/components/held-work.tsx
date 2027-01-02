import type { Project } from "@szumworks/shared/schemas/project";
import type { RunSummary } from "@szumworks/shared/schemas/run";
import type { Task } from "@szumworks/shared/schemas/task";
import { useTranslation } from "react-i18next";

import { WorkTable } from "~/features/work";
import type { HeldTask } from "../utils/foreman-work";
import { useHeldRow } from "./held-row";

type HeldWorkProps = {
  /** In the order the foreman would take them. */
  held: Array<HeldTask>;
  projects: Array<Project>;
  runs: Array<RunSummary>;
  tasks: Array<Task>;
};

/** Tasks that will not start without a change. */
export function HeldWork({ held, projects, runs, tasks }: HeldWorkProps) {
  const { t } = useTranslation("factory");
  const rowOf = useHeldRow({ projects, runs, tasks });
  const entries = held.map((task) => ({
    ...rowOf(task),
    key: task.key,
    priority: task.priority ?? undefined,
    projectName: projects.find((project) => project.id === task.projectId)?.name ?? "",
    taskId: task.taskId,
    title: task.title
  }));

  return <WorkTable entries={entries} label={t("foreman.onHold")} nothing={t("foreman.nothingOnHold")} />;
}
