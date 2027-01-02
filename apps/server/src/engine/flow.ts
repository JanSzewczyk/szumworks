import { type Failure, FLOW_STEPS, RunFlow, RunStepKind, RunStepStatus } from "@szumworks/shared/run";

export type FlowStep = {
  kind: RunStepKind;
  round: number;
  status: RunStepStatus;
  failure: Failure | null;
  changedFiles: ReadonlyArray<string>;
};

export type PlannedStep = { kind: RunStepKind; round: number };

export type FlowRules = { flow: RunFlow; maxFixRounds: number };

/** Fixes made since the user last decided: each of their notes opens a new set of rounds. */
function roundsUsed(steps: ReadonlyArray<FlowStep>): number {
  const since = steps.slice(steps.findLastIndex((step) => step.kind === RunStepKind.DECISION) + 1);
  return new Set(since.filter((step) => step.kind === RunStepKind.FIXES).map((step) => step.round)).size;
}

/**
 * What a run does next, from nothing but the steps it has saved, or `null` when it ends with what it has found.
 * That is why a restarted server goes on where the previous one stopped: a finished step is never planned again,
 * an unfinished one is planned once more.
 */
export function nextStep(steps: ReadonlyArray<FlowStep>, { flow, maxFixRounds }: FlowRules): PlannedStep | null {
  const kinds = FLOW_STEPS[flow];
  const last = steps.at(-1);
  if (!last) return { kind: kinds[0] ?? RunStepKind.PREPARE, round: 0 };
  const { kind, round, status } = last;
  const passed = status === RunStepStatus.PASSED || status === RunStepStatus.SKIPPED;

  /** A red starting point is repaired outside the run, so the next try starts from the repaired branch. */
  if (kind === RunStepKind.BASELINE && status === RunStepStatus.FAILED) return { kind: RunStepKind.PREPARE, round };
  if (!passed && (status !== RunStepStatus.FAILED || last.failure)) return { kind, round };

  const fixesLeft = roundsUsed(steps) < maxFixRounds;
  const repair = fixesLeft ? { kind: RunStepKind.FIXES, round: round + 1 } : { kind: RunStepKind.DECISION, round };
  switch (kind) {
    case RunStepKind.PREPARE:
      if (!passed) return { kind, round };
      return { kind: kinds.includes(RunStepKind.REPORT) ? RunStepKind.REPORT : RunStepKind.BASELINE, round };
    case RunStepKind.BASELINE:
      return { kind: RunStepKind.BUILD, round };
    case RunStepKind.BUILD:
      /** A task that changes nothing is blocked; a routine has simply found nothing to do. */
      if (flow !== RunFlow.TASK && last.changedFiles.length === 0) return null;
      return { kind: kinds.includes(RunStepKind.TESTS) ? RunStepKind.TESTS : RunStepKind.GATE, round };
    case RunStepKind.TESTS:
      return { kind: RunStepKind.GATE, round };
    case RunStepKind.GATE:
      return passed ? { kind: RunStepKind.REVIEW, round } : repair;
    case RunStepKind.REVIEW:
      return passed ? { kind: RunStepKind.DECISION, round } : repair;
    case RunStepKind.FIXES:
      /** Nothing was changed, so the gate and the review would only repeat themselves. */
      return { kind: last.changedFiles.length > 0 ? RunStepKind.GATE : RunStepKind.DECISION, round };
    case RunStepKind.DECISION:
      return passed ? { kind: RunStepKind.PUBLISH, round } : { kind: RunStepKind.FIXES, round: round + 1 };
    case RunStepKind.REPORT:
      return null;
    default:
      return { kind: RunStepKind.PUBLISH, round };
  }
}
