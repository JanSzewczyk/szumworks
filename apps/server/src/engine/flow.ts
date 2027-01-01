import type { Failure } from "@szumworks/shared/schemas/run";
import { type FlowStep, RunStepKind, StepActor, StepEach, StepGate } from "@szumworks/shared/types/flow";
import { RunStepStatus } from "@szumworks/shared/types/run";

/** A saved step as the flow sees it. */
export type PastStep = {
  kind: RunStepKind;
  round: number;
  status: RunStepStatus;
  failure: Failure | null;
  changedFiles: ReadonlyArray<string>;
  modulePath: string | null;
  part: string | null;
};

export type PlannedStep = Pick<PastStep, "kind" | "modulePath" | "part" | "round">;

export type FlowRules<Step extends PastStep = PastStep> = {
  /** The steps of the run in their order. */
  flow: ReadonlyArray<FlowStep>;
  maxFixRounds: number;
  /** Modules of the run in the order they are worked on. Empty for a flow without steps of a module. */
  modules: ReadonlyArray<string>;
  /** Who takes part in a step that is repeated for each member. */
  partsOf(kind: RunStepKind): ReadonlyArray<string>;
  /** Modules that what was sent back is about, or none when it does not say. */
  affectedBy(steps: ReadonlyArray<Step>): ReadonlyArray<string>;
};

/** One place of the flow: a step, for one of the modules when it is repeated for them. */
type Slot = { step: FlowStep; modulePath: string | null };

function slotsOf(flow: ReadonlyArray<FlowStep>, modules: ReadonlyArray<string>): Array<Slot> {
  const slots: Array<Slot> = [];
  let group: Array<FlowStep> = [];
  function close(): void {
    for (const modulePath of modules) slots.push(...group.map((step) => ({ modulePath, step })));
    group = [];
  }
  for (const step of flow) {
    if (step.each === StepEach.MODULE) {
      group.push(step);
      continue;
    }
    close();
    slots.push({ modulePath: null, step });
  }
  close();
  return slots;
}

function hasPassed({ status }: PastStep): boolean {
  return status === RunStepStatus.PASSED || status === RunStepStatus.SKIPPED;
}

/** Found something to repair, unlike a step that could not be finished, which says why in `failure`. */
function hasObjected({ failure, status }: PastStep): boolean {
  return status === RunStepStatus.FAILED && !failure;
}

/**
 * What a run does next, from nothing but the steps it has saved, or `null` when it ends with what it has found.
 * That is why a restarted server goes on where the previous one stopped: a finished step is never planned again,
 * an unfinished one is planned once more. More than one step means that they run at the same time.
 */
export function nextSteps<Step extends PastStep>(
  steps: ReadonlyArray<Step>,
  rules: FlowRules<Step>
): Array<PlannedStep> | null {
  const slots = slotsOf(rules.flow, rules.modules);
  const last = steps.at(-1);
  const at = last
    ? slots.findIndex(({ modulePath, step }) => step.kind === last.kind && modulePath === last.modulePath)
    : -1;
  const current = slots[at];
  if (!last || !current) return advance(0);

  const { retriesFrom } = current.step;
  if (retriesFrom && last.status === RunStepStatus.FAILED) return [planned(retriesFrom, last.round)];
  const unfinished = missing(current, last.round);
  if (unfinished.length > 0) return unfinished;

  /** Neighbouring verdicts are collected, so that what they found is repaired together. */
  const { gate } = current.step;
  const following = slots[at + 1];
  if (gate === StepGate.REVIEW && following?.step.gate === StepGate.REVIEW) return advance(at + 1);

  const heard = new Set([last.kind, ...(gate === StepGate.REVIEW ? verdictsBefore(at) : [])]);
  const objections = steps.filter(
    (step) =>
      heard.has(step.kind) &&
      step.round === last.round &&
      step.modulePath === last.modulePath &&
      hasObjected(latest(step))
  );
  if (objections.length > 0) return sendBack(objections);
  if (last.kind === RunStepKind.PUBLISH) return [planned(RunStepKind.PUBLISH, last.round)];
  if (current.step.endsUnchanged && last.changedFiles.length === 0) return null;
  /** The module's checks would only fail the same way. */
  if (current.step.isRepair && last.changedFiles.length === 0 && returned()?.modulePath) return askUser(last.round);
  return advance(at + 1);

  function verdictsBefore(index: number): Array<RunStepKind> {
    const before = slots.slice(0, index).map(({ step }) => step);
    return before.slice(before.findLastIndex((step) => step.gate !== StepGate.REVIEW) + 1).map(({ kind }) => kind);
  }

  function planned(kind: RunStepKind, round: number, modulePath: string | null = null): PlannedStep {
    return { kind, modulePath, part: null, round };
  }

  function latest({ kind, modulePath, part, round }: PlannedStep): Step {
    return steps.findLast(
      (step) => step.kind === kind && step.modulePath === modulePath && step.part === part && step.round === round
    ) as Step;
  }

  function of(kind: RunStepKind, modulePath: string | null): Array<Step> {
    return steps.filter((step) => step.kind === kind && step.modulePath === modulePath);
  }

  /** What of a place has not been finished in a round: all of it, when nothing has. */
  function missing({ modulePath, step }: Slot, round: number): Array<PlannedStep> {
    const parts = step.each === StepEach.MEMBER ? rules.partsOf(step.kind) : [null];
    const open = parts
      .map((part) => ({ kind: step.kind, modulePath, part, round }))
      .filter((item) => {
        const saved = latest(item);
        return !(saved && (hasPassed(saved) || hasObjected(saved)));
      });
    return step.isParallel ? open : open.slice(0, 1);
  }

  /** A module counts its own rounds and those of the whole run, not those of its neighbours. */
  function roundOf(modulePath: string | null): number {
    const counted = steps.filter(
      (step) => modulePath === null || step.modulePath === null || step.modulePath === modulePath
    );
    return Math.max(0, ...counted.map((step) => step.round));
  }

  function isUsers(kind: RunStepKind): boolean {
    return slots.some(({ step }) => step.kind === kind && step.actor === StepActor.USER);
  }

  /** When the rounds are used up, the next place where the user decides, or the one before. */
  function askUser(round: number): Array<PlannedStep> | null {
    const user = [...slots.slice(at + 1), ...slots.slice(0, at).reverse()].find(
      ({ step }) => step.actor === StepActor.USER
    );
    return user ? [planned(user.step.kind, round)] : null;
  }

  /** What was last sent back in the whole run or in the module that is worked on. */
  function returned(): Step | undefined {
    return steps.findLast((step) => hasObjected(step));
  }

  function repairedIn(since: Step): ReadonlyArray<string> {
    const index = steps.lastIndexOf(since);
    const round = steps.slice(0, index + 1).filter((step) => step.round === since.round && hasObjected(step));
    const started = rules.modules.filter((path) => steps.slice(0, index).some((step) => step.modulePath === path));
    const affected = rules.affectedBy(round.filter((step) => step.modulePath === null));
    const named = started.filter((path) => affected.includes(path));
    return named.length > 0 ? named : started;
  }

  function sendBack(objections: ReadonlyArray<Step>): Array<PlannedStep> | null {
    const { modulePath, round } = objections[0] as Step;
    const target = current?.step.returnsTo;
    if (!target) return null;
    if (current?.step.actor !== StepActor.USER) {
      /** Each note of the user opens a new set of rounds. */
      const since = steps.slice(steps.findLastIndex((step) => isUsers(step.kind)) + 1);
      const used = new Set(
        since
          .filter((step) => hasObjected(step) && step.modulePath === modulePath && step.round !== round)
          .map((step) => step.round)
      );
      if (used.size >= rules.maxFixRounds) return askUser(round);
    }
    const next = roundOf(modulePath) + 1;
    if (modulePath !== null) return [planned(target, next, modulePath)];
    const isPerModule = slots.some((slot) => slot.step.kind === target && slot.modulePath !== null);
    if (!isPerModule) return [planned(target, next)];
    const [first] = repairedIn(objections.at(-1) as Step);
    return first === undefined ? null : [planned(target, next, first)];
  }

  /** The first place from here on that still has something to do. */
  function advance(from: number): Array<PlannedStep> | null {
    /** Only what was sent back for the whole run leads through the modules once more. */
    const cause = steps.findLast((step) => hasObjected(step) && step.modulePath === null);
    const after = cause ? steps.slice(steps.lastIndexOf(cause) + 1) : [];
    const repairs = after.filter((step) => step.kind === RunStepKind.FIXES);
    for (const slot of slots.slice(from)) {
      const { modulePath, step } = slot;
      if (step.isRepair) {
        const isDue =
          cause !== undefined &&
          repairs.length > 0 &&
          modulePath !== null &&
          repairedIn(cause).includes(modulePath) &&
          !repairs.some((repair) => repair.modulePath === modulePath);
        if (isDue) return [planned(step.kind, repairs[0]?.round ?? 0, modulePath)];
        continue;
      }
      if (step.isOnce && of(step.kind, modulePath).some(hasPassed)) continue;
      if (modulePath !== null && isSettled(slot)) continue;
      if (step.gate === StepGate.CHECKS && modulePath === null && repairs.length > 0) {
        /** Nothing was changed, so the gate and the review would only repeat themselves. */
        if (after.every((item) => item.changedFiles.length === 0)) return askUser(last?.round ?? 0);
      }
      const due = missing(slot, roundOf(modulePath));
      if (due.length > 0) return due;
    }
    return null;
  }

  /** The checks of a module hold until something changes in it. */
  function isSettled({ modulePath, step }: Slot): boolean {
    const [checked] = of(step.kind, modulePath).slice(-1);
    if (step.gate !== StepGate.CHECKS || !checked || !hasPassed(checked)) return false;
    return steps
      .slice(steps.lastIndexOf(checked) + 1)
      .every((item) => item.modulePath !== modulePath || item.changedFiles.length === 0);
  }
}
