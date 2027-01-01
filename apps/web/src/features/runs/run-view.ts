import {
  type ReviewNote,
  RUN_STEPS,
  type RunDetails,
  type RunStep,
  RunStepKind,
  RunStepStatus
} from "@szumworks/shared/run";
import { MemberRole } from "@szumworks/shared/team";

export type StepView = {
  kind: RunStepKind;
  /** `pending` also for a step that is going to run again in this round. */
  status: RunStepStatus | "pending";
  /** Oldest first. */
  attempts: Array<RunStep>;
};

function statusOf(kind: RunStepKind, attempts: Array<RunStep>, current: RunStep | undefined): StepView["status"] {
  const last = attempts.at(-1);
  if (!current) return "pending";
  const order = RUN_STEPS.indexOf(kind) - RUN_STEPS.indexOf(current.kind);
  /** A round of fixes goes back to the gate, so the fixes stand after the step that runs now. */
  if (order > 0 && !(kind === RunStepKind.FIXES && last && last.round === current.round)) return "pending";
  return last?.status ?? RunStepStatus.SKIPPED;
}

/** The nine steps with what has happened in each, in the order they are shown. */
export function stepViews(steps: Array<RunStep>): Array<StepView> {
  const current = steps.at(-1);
  return RUN_STEPS.map((kind) => {
    const attempts = steps.filter((step) => step.kind === kind);
    return { attempts, kind, status: statusOf(kind, attempts, current) };
  });
}

type Evidence = { step: RunStep; role: MemberRole; met: boolean; text: string };

export type CriterionView = {
  text: string;
  /** `null` when nobody has judged it; not met as soon as one member says so. */
  met: boolean | null;
  evidence: Array<Evidence>;
};

/** Who did not write the code speaks first. */
const JUDGES: ReadonlyArray<MemberRole> = [MemberRole.REVIEWER, MemberRole.TESTER, MemberRole.DEVELOPER];

/** What each member said last about every criterion of the task. */
export function criterionViews({ run, steps }: Pick<RunDetails, "run" | "steps">): Array<CriterionView> {
  return run.task.criteria.map((text, index) => {
    const evidence = JUDGES.flatMap((role): Array<Evidence> => {
      const step = steps.findLast((item) => item.role === role && item.result);
      const judged = step?.result?.criteria.find((item) => item.criterion === index + 1);
      return step && judged ? [{ met: judged.met, role, step, text: judged.evidence }] : [];
    });
    return { evidence, met: evidence.length === 0 ? null : evidence.every((item) => item.met), text };
  });
}

/** Notes on the change as it is now, and those on its earlier versions. */
export function splitNotes({ notes, steps }: Pick<RunDetails, "notes" | "steps">): {
  current: Array<ReviewNote>;
  earlier: Array<ReviewNote>;
} {
  const latest = new Set(
    [RunStepKind.TESTS, RunStepKind.REVIEW].map(
      (kind) => steps.findLast((step) => step.kind === kind && step.result)?.id
    )
  );
  return {
    current: notes.filter((note) => latest.has(note.stepId)),
    earlier: notes.filter((note) => !latest.has(note.stepId))
  };
}
