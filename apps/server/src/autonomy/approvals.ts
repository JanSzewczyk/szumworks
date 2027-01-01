import { RunFlow } from "@szumworks/shared/types/flow";
import { CiState, DecisionKind, RunStatus } from "@szumworks/shared/types/run";
import { ChangeClass } from "@szumworks/shared/types/statistics";
import { classOf, type Fact, isAutomatic, isWithoutFixes } from "#statistics/facts";

const REFUSED = new Set<RunStatus>([RunStatus.CLOSED, RunStatus.DISCARDED]);

/** A change of the class, or one that was made to be and that the user threw away before its diff was read. */
function isOfClass(fact: Fact): boolean {
  const { flow, isToolPatch, status } = fact.run;
  return classOf(fact) === ChangeClass.DEV_TOOLS || (flow === RunFlow.DEV_TOOLS && !isToolPatch && REFUSED.has(status));
}

/** Approved by the user, merged as they saw it, and nothing bad has come of it. What is not known is not that. */
function isTrusted(fact: Fact): boolean {
  const { decisions, outcome } = fact;
  const wasApproved = decisions.some((decision) => decision.kind === DecisionKind.APPROVE && !decision.isAutomatic);
  const isBad = Boolean(outcome?.revertedAt || outcome?.bugAt) || outcome?.ci === CiState.FAILED;
  return wasApproved && !isBad && isWithoutFixes(fact) === true;
}

/**
 * Changes of the class the user has approved in a row, counted back from the latest. What the factory merged by itself
 * neither adds to them nor breaks the row.
 */
export function approvalsInRow(facts: ReadonlyArray<Fact>, projectId: string, countFrom: Date | null): number {
  const ended = facts
    .filter((fact) => fact.run.projectId === projectId && isOfClass(fact) && !isAutomatic(fact))
    .filter(({ run }) => run.finishedAt !== null && (run.status === RunStatus.MERGED || REFUSED.has(run.status)))
    .filter(({ run }) => countFrom === null || (run.finishedAt?.getTime() ?? 0) > countFrom.getTime())
    .sort((a, b) => (b.run.finishedAt?.getTime() ?? 0) - (a.run.finishedAt?.getTime() ?? 0));
  const broken = ended.findIndex((fact) => !isTrusted(fact));
  return broken === -1 ? ended.length : broken;
}
