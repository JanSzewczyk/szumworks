import type { ReviewNote, Run, RunDetails, RunEvidence, RunStep } from "@szumworks/shared/schemas/run";
import { type FlowOfRun, type FlowStep, RunStepKind, StepActor, StepEach } from "@szumworks/shared/types/flow";
import { RunStatus, RunStepStatus } from "@szumworks/shared/types/run";
import { MemberRole } from "@szumworks/shared/types/team";
import { flowStep, makesChange, stepsOf } from "@szumworks/shared/utils/flow";

export type StepView = {
  /** Tells the same step of two modules apart. */
  key: string;
  kind: RunStepKind;
  /** The module the step is for, in a run that goes through several. */
  modulePath: string | null;
  /** `pending` also for a step that is going to run again in this round. */
  status: RunStepStatus | "pending";
  /** Oldest first. */
  attempts: Array<RunStep>;
};

type Place = { step: FlowStep; modulePath: string | null };

/** The flow written out: neighbouring steps of a module go together, once for each module. */
function placesOf(run: FlowOfRun, modulePaths: ReadonlyArray<string>): Array<Place> {
  const steps = stepsOf(run);
  const inModules = steps.filter((step) => step.each === StepEach.MODULE);
  const [first] = inModules;
  return steps.flatMap((step): Array<Place> => {
    if (step.each !== StepEach.MODULE) return [{ modulePath: null, step }];
    return step === first
      ? modulePaths.flatMap((modulePath) => inModules.map((item) => ({ modulePath, step: item })))
      : [];
  });
}

/** Several members can share a step; the one who is not done yet speaks for all. */
const LOUDEST: ReadonlyArray<RunStepStatus> = [
  RunStepStatus.RUNNING,
  RunStepStatus.WAITING,
  RunStepStatus.FAILED,
  RunStepStatus.INTERRUPTED
];

function lastStatus(attempts: Array<RunStep>): RunStepStatus | undefined {
  const last = attempts.at(-1);
  if (!last) return undefined;
  const byPart = new Map(
    attempts.filter((step) => step.round === last.round).map((step) => [step.part, step.status] as const)
  );
  const statuses = new Set(byPart.values());
  return LOUDEST.find((status) => statuses.has(status)) ?? last.status;
}

type Moment = {
  current: RunStep;
  /** The step comes after the one that runs now. */
  isAhead: boolean;
  /** A check that can still ask for fixes has not passed yet. The user's own decision does not count. */
  canGoBack: boolean;
};

function statusOf(
  { step }: Place,
  attempts: Array<RunStep>,
  { canGoBack, current, isAhead }: Moment
): StepView["status"] {
  const last = lastStatus(attempts);
  if (!isAhead) return last ?? (step.isRepair && canGoBack ? "pending" : RunStepStatus.SKIPPED);
  /**
   * A round of fixes goes back, so what it does not repeat stands after the step that runs now: the fixes themselves,
   * the work done once, and the modules it leaves alone.
   */
  const isKept =
    step.isOnce || step.each === StepEach.MODULE || (step.isRepair && attempts.at(-1)?.round === current.round);
  return isKept ? (last ?? "pending") : "pending";
}

/** The steps of the run's flow with what has happened in each, in the order they are shown. */
export function stepViews(
  steps: Array<RunStep>,
  { flow, flowPlan, modulePaths }: Pick<Run, "flow" | "flowPlan" | "modulePaths">
): Array<StepView> {
  const places = placesOf({ flow, flowPlan }, modulePaths).map((place) => ({
    ...place,
    attempts: steps.filter((item) => item.kind === place.step.kind && isIn(place, item))
  }));
  const current = steps.at(-1);
  const now = places.findIndex(({ attempts }) => current !== undefined && attempts.includes(current));
  const canGoBack = places.slice(Math.max(0, now)).some(({ step }) => step.returnsTo && step.actor !== StepActor.USER);
  return places.map(({ attempts, ...place }, index) => ({
    attempts,
    key: [place.step.kind, place.modulePath].filter(Boolean).join(":"),
    kind: place.step.kind,
    modulePath: place.modulePath,
    status: current ? statusOf(place, attempts, { canGoBack, current, isAhead: index > now }) : "pending"
  }));
}

/** A step for the whole run may still name the run's only module. */
function isIn({ modulePath }: Place, step: RunStep): boolean {
  return modulePath === null || step.modulePath === modulePath;
}

/** A decision is made above the tabs and has nothing to show in the list of steps. */
export function isUserStep(run: FlowOfRun, kind: RunStepKind): boolean {
  return flowStep(run, kind)?.actor === StepActor.USER;
}

/** A run that ends in a change of the project, and not in a report or a plan. */
export function isChange({ flow, status }: Pick<Run, "flow" | "status">): boolean {
  return makesChange(flow) && status !== RunStatus.REPORTED;
}

type Judgement = { step: RunStep; role: MemberRole; met: boolean; text: string };

export type CriterionView = {
  text: string;
  /** Met only with a proof the server has checked; what a member says is not one. */
  state: "met" | "notMet" | "unproven";
  judgements: Array<Judgement>;
  proofs: Array<RunEvidence>;
};

/** Who did not write the code speaks first. */
const JUDGES: ReadonlyArray<MemberRole> = [MemberRole.REVIEWER, MemberRole.QA, MemberRole.TESTER, MemberRole.DEVELOPER];
const INDEPENDENT = new Set<MemberRole>([MemberRole.REVIEWER, MemberRole.QA]);

/** Fixes replace what the same member said while building. */
function jobOf({ kind, modulePath, part }: RunStep): string {
  return [kind === RunStepKind.FIXES ? RunStepKind.BUILD : kind, modulePath, part].join(":");
}

/**
 * Several members name the same test or run the same command, so each proof counts once. What was refused or is out of
 * date matters only while nothing else proves the criterion.
 */
function distinct(proofs: ReadonlyArray<RunEvidence>): Array<RunEvidence> {
  const valid = proofs.filter((proof) => proof.isValid);
  const shown = valid.length > 0 ? valid : proofs;
  return [
    ...new Map(
      shown.map((proof) => [[proof.kind, proof.ref, proof.kind === "test" && proof.name].join("\n"), proof])
    ).values()
  ];
}

/** What each member said last about every criterion of the task, and what proves it. */
export function criterionViews({
  evidence,
  run,
  steps
}: Pick<RunDetails, "evidence" | "run" | "steps">): Array<CriterionView> {
  const latest = [...new Map(steps.filter((step) => step.result).map((step) => [jobOf(step), step])).values()];
  return run.task.criteria.map((text, index) => {
    const judgements = JUDGES.flatMap((role) =>
      latest
        .filter((step) => step.role === role)
        .flatMap((step): Array<Judgement> => {
          const judged = step.result?.criteria.find((item) => item.criterion === index + 1);
          return judged ? [{ met: judged.met, role, step, text: judged.evidence }] : [];
        })
    );
    const proofs = distinct(evidence.filter((item) => item.criterion === index + 1));
    /** Who built one module of several cannot tell how the whole ends. */
    const independent = judgements.filter(({ role }) => INDEPENDENT.has(role));
    const judges = independent.length > 0 ? independent : judgements;
    const isRefused = judges.some((item) => !item.met);
    const state = isRefused ? "notMet" : proofs.some((item) => item.isValid) ? "met" : "unproven";
    const told = judgements.filter(({ met, role }) => !met || independent.length === 0 || INDEPENDENT.has(role));
    return { judgements: told, proofs, state, text };
  });
}

/** Steps that leave notes on what was made before them, or on the document they wrote. */
const NOTED = new Set<RunStepKind>([
  RunStepKind.TESTS,
  RunStepKind.VERIFY,
  RunStepKind.REVIEW,
  RunStepKind.QA,
  RunStepKind.SPECIFICATION,
  RunStepKind.PLAN,
  RunStepKind.PLAN_REVIEW
]);

/** Notes on the change as it is now, and those on its earlier versions. */
export function splitNotes({ notes, steps }: Pick<RunDetails, "notes" | "steps">): {
  current: Array<ReviewNote>;
  earlier: Array<ReviewNote>;
} {
  const latest = new Set([
    ...new Map(
      steps.filter((step) => NOTED.has(step.kind) && step.result).map((step) => [jobOf(step), step.id])
    ).values()
  ]);
  return {
    current: notes.filter((note) => latest.has(note.stepId)),
    earlier: notes.filter((note) => !latest.has(note.stepId))
  };
}
