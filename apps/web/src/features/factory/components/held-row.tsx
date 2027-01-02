import { Button } from "@szum-tech/design-system";
import { type HeldReason, HoldReason } from "@szumworks/shared/types/factory";
import { Link } from "@tanstack/react-router";
import type * as React from "react";
import { useTranslation } from "react-i18next";

import type { WorkEntry } from "~/features/work";
import { type HeldTask, type HoldFacts, holdFacts, type Known } from "../utils/foreman-work";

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
  const params = { projectId };
  const [change, ...others] = facts.changes;

  switch (reason) {
    case HoldReason.BUDGET:
      return <Link {...props} search={{ tab: "config" }} to="/team/foreman" />;
    case HoldReason.GATE_NOT_GREEN:
      return <Link {...props} params={params} to="/projects/$projectId/gate" />;
    case HoldReason.LINE_OFF:
      return facts.isReportOnly ? (
        <Link {...props} params={params} to="/projects/$projectId/config" />
      ) : (
        <Link {...props} search={{ project: projectId, tab: "config" }} to="/team/foreman" />
      );
    case HoldReason.PROJECT_OFF:
      return <Link {...props} params={params} to="/projects/$projectId" />;
    default:
      return change && others.length === 0 ? (
        <Link {...props} params={{ runId: change.id }} to="/runs/$runId" />
      ) : (
        <Link {...props} search={{ projectId }} to="/runs" />
      );
  }
}

/** Why a task is on hold and the button that helps, for its row of the work table. */
export function useHeldRow(known: Known): (task: HeldTask) => Pick<WorkEntry, "end" | "state"> {
  const { t } = useTranslation(["factory", "tasks"]);

  function textOf(reason: HeldReason, { changes, isReportOnly, line }: HoldFacts): string {
    if (reason === HoldReason.REVIEWS) return t("holds.reviews", { count: changes.length });
    if (line === null) return t(`holds.${reason}`);
    const name = t(`tasks:lines.${line}`);
    return isReportOnly ? t("holds.line-reports", { line: name }) : t("holds.line-off-named", { line: name });
  }

  return (task) => {
    const { detail, projectId, reason, title } = task;
    const facts = holdFacts(task, known);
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
      state: { detail, phase: "held", text: textOf(reason, facts), waitsForUser: facts.changes.length > 0 }
    };
  };
}
