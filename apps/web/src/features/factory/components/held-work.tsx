import { Button } from "@szum-tech/design-system";
import type { Project } from "@szumworks/shared/schemas/project";
import type { RunSummary } from "@szumworks/shared/schemas/run";
import type { Task } from "@szumworks/shared/schemas/task";
import { type HeldReason, HoldReason } from "@szumworks/shared/types/factory";
import { Link } from "@tanstack/react-router";
import type * as React from "react";
import { useTranslation } from "react-i18next";

import { type WorkItem, WorkTable } from "~/features/work";
import { type HeldTask, type HoldFacts, holdFacts } from "../utils/foreman-work";

/** Reasons the user can do something about in the app. Docker is started outside it; a refusal explains itself. */
const SOLVABLE = [
  HoldReason.BUDGET,
  HoldReason.GATE_NOT_GREEN,
  HoldReason.LINE_OFF,
  HoldReason.PROJECT_OFF,
  HoldReason.REVIEWS
] as const;

type Solvable = (typeof SOLVABLE)[number];

type SolutionLinkProps = {
  reason: Solvable;
  facts: HoldFacts;
  projectId: string;
  children?: React.ReactNode;
};

/** Leads to where the reason can be dealt with. */
function SolutionLink({ reason, facts, projectId, ...props }: SolutionLinkProps) {
  const ofProject = { params: { projectId }, to: "/projects/$projectId" } as const;
  const [change, ...others] = facts.changes;

  switch (reason) {
    case HoldReason.BUDGET:
      return <Link {...props} search={{ tab: "config" }} to="/team/foreman" />;
    case HoldReason.GATE_NOT_GREEN:
      return <Link {...props} {...ofProject} search={{ tab: "gate" }} />;
    case HoldReason.LINE_OFF:
      return facts.isReportOnly ? (
        <Link {...props} {...ofProject} search={{ tab: "config" }} />
      ) : (
        <Link {...props} search={{ project: projectId, tab: "config" }} to="/team/foreman" />
      );
    case HoldReason.PROJECT_OFF:
      return <Link {...props} {...ofProject} />;
    default:
      return change && others.length === 0 ? (
        <Link {...props} params={{ runId: change.id }} to="/runs/$runId" />
      ) : (
        <Link {...props} search={{ projectId }} to="/runs" />
      );
  }
}

type HeldWorkProps = {
  /** In the order the foreman would take them. */
  held: Array<HeldTask>;
  projects: Array<Project>;
  runs: Array<RunSummary>;
  tasks: Array<Task>;
};

/** Tasks that will not start without a change. */
export function HeldWork({ held, projects, runs, tasks }: HeldWorkProps) {
  const { t } = useTranslation(["factory", "tasks"]);

  function textOf(reason: HeldReason, { changes, isReportOnly, line }: HoldFacts): string {
    if (reason === HoldReason.REVIEWS) return t("holds.reviews", { count: changes.length });
    if (line === null) return t(`holds.${reason}`);
    const name = t(`tasks:lines.${line}`);
    return isReportOnly ? t("holds.line-reports", { line: name }) : t("holds.line-off-named", { line: name });
  }

  function itemOf(task: HeldTask): WorkItem {
    const { detail, priority, projectId, reason, taskId, title } = task;
    const facts = holdFacts(task, { projects, runs, tasks });
    const solvable = SOLVABLE.find((item) => item === reason);
    const action = solvable ? t(`holds.actions.${solvable}`) : "";

    return {
      end: solvable ? (
        <Button aria-label={t("holds.actionFor", { action, title })} asChild size="sm" variant="outline">
          <SolutionLink facts={facts} projectId={projectId} reason={solvable}>
            {action}
          </SolutionLink>
        </Button>
      ) : null,
      key: taskId,
      priority,
      projectName: projects.find((project) => project.id === projectId)?.name ?? "",
      state: { detail, phase: "held", text: textOf(reason, facts), waitsForUser: facts.changes.length > 0 },
      taskId,
      title
    };
  }

  return <WorkTable items={held.map(itemOf)} label={t("foreman.onHold")} nothing={t("foreman.nothingOnHold")} />;
}
