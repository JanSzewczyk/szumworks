import { ServiceError, ServiceErrorCode } from "@szumworks/shared/lib/service-error";
import type { FactoryLimits } from "@szumworks/shared/schemas/factory";
import { HoldReason } from "@szumworks/shared/types/factory";
import { RunFlow, RunStepKind } from "@szumworks/shared/types/flow";
import { RunStatus, RunStepStatus } from "@szumworks/shared/types/run";
import { makesChange } from "@szumworks/shared/utils/flow";
import { isRunOpen } from "@szumworks/shared/utils/run-status";
import i18next from "i18next";

/** An open run as the limits see it. */
export type OpenRun = {
  id: string;
  flow: RunFlow;
  projectId: string;
  status: RunStatus;
  lastStep: { kind: RunStepKind; status: RunStepStatus } | null;
};

const Place = {
  /** Stopped, blocked or a feature that waits for an answer: nothing happens until the user decides. */
  HALTED: "halted",
  /** Goes on as soon as there is room. */
  QUEUED: "queued",
  /** A finished change that waits for the user or is on its way to GitHub. */
  REVIEW: "review",
  /** An agent works, or will without anyone's decision. An unanswered question keeps its place. */
  WORKING: "working"
} as const;

type Place = (typeof Place)[keyof typeof Place];

/** Publishing costs nothing and follows the user's approval, so it never waits for room. */
export function isPublishing({ lastStep }: Pick<OpenRun, "lastStep">): boolean {
  if (lastStep?.kind === RunStepKind.PUBLISH) return true;
  return lastStep?.kind === RunStepKind.DECISION && lastStep.status === RunStepStatus.PASSED;
}

/** A feature can wait for days for an answer or an approval. Meanwhile it costs nothing and reviews nothing. */
export function isIdea({ flow, status }: Pick<OpenRun, "flow" | "status">): boolean {
  return flow === RunFlow.FEATURE && (status === RunStatus.WAITING_ANSWER || status === RunStatus.WAITING_DECISION);
}

function placeOf(run: OpenRun): Place {
  if (isIdea(run)) return Place.HALTED;
  switch (run.status) {
    case RunStatus.BLOCKED:
    case RunStatus.STOPPED:
      return Place.HALTED;
    case RunStatus.WAITING_SLOT:
      return Place.QUEUED;
    case RunStatus.PUBLISHED:
    case RunStatus.WAITING_DECISION:
    case RunStatus.WAITING_GITHUB:
      return Place.REVIEW;
    default:
      return isPublishing(run) ? Place.REVIEW : Place.WORKING;
  }
}

/** The runs that take a place: an agent works, or will without anyone's decision. */
export function activeRuns(open: ReadonlyArray<OpenRun>): Array<OpenRun> {
  return open.filter((run) => isRunOpen(run.status) && placeOf(run) === Place.WORKING);
}

export type Request = {
  projectId: string;
  flow: RunFlow;
  /** Set when a run that already exists asks for room. */
  runId?: string;
};

/**
 * The one decision whether work may begin, for the foreman, the user's button and the routines alike. Everything
 * it looks at is in the database, so it holds after a restart. Call it in the same transaction that starts the work.
 *
 * A change under way will wait for a review too, so it counts as one from its start. A new run also leaves room
 * for the ones that already wait for it.
 */
export function limitReached(
  { projectId, flow, runId }: Request,
  { limits, open, spentUsd }: { limits: FactoryLimits; open: ReadonlyArray<OpenRun>; spentUsd: number }
): HoldReason | null {
  const places = open.filter((run) => run.id !== runId).map((run) => ({ ...run, place: placeOf(run) }));
  const working = places.filter(
    (run) => run.place === Place.WORKING || (run.place === Place.QUEUED && runId === undefined)
  );
  const here = working.filter((run) => run.projectId === projectId);
  const reviews = places.filter((run) => run.place === Place.REVIEW && run.projectId === projectId);
  const isChange = makesChange(flow);

  if (limits.dailyBudgetUsd !== null && spentUsd >= limits.dailyBudgetUsd) return HoldReason.BUDGET;
  if (isChange && reviews.length + here.filter((run) => makesChange(run.flow)).length >= limits.maxReviewsPerProject) {
    return here.length >= limits.maxRunsPerProject ? HoldReason.PROJECT_RUNS : HoldReason.REVIEWS;
  }
  if (here.length >= limits.maxRunsPerProject) return HoldReason.PROJECT_RUNS;
  return working.length >= limits.maxRuns ? HoldReason.RUNS : null;
}

/** A refusal the foreman can tell from a broken task: it tries again when the reason is gone. */
export class HoldError extends ServiceError {
  readonly reason: HoldReason;

  constructor(reason: HoldReason, message: string) {
    super(ServiceErrorCode.ALREADY_EXISTS, message);
    this.name = "HoldError";
    this.reason = reason;
  }
}

/** What the user reads when work cannot begin. */
export function holdError(reason: HoldReason, limits: FactoryLimits): HoldError {
  const messages: Record<HoldReason, () => string> = {
    [HoldReason.BUDGET]: () => i18next.t("errors:limitBudget"),
    [HoldReason.CONTAINER]: () => i18next.t("errors:container"),
    [HoldReason.FACTORY_OFF]: () => i18next.t("errors:factoryOff"),
    [HoldReason.GATE_NOT_GREEN]: () => i18next.t("errors:projectGateNotGreen"),
    [HoldReason.LINE_OFF]: () => i18next.t("errors:lineOff"),
    [HoldReason.PROJECT_OFF]: () => i18next.t("errors:projectDisabled"),
    [HoldReason.PROJECT_RUNS]: () => i18next.t("errors:limitProjectRuns", { limit: limits.maxRunsPerProject }),
    [HoldReason.REFUSED]: () => i18next.t("errors:runCannot"),
    [HoldReason.REVIEWS]: () => i18next.t("errors:limitReviews", { limit: limits.maxReviewsPerProject }),
    [HoldReason.SLICE]: () => i18next.t("errors:sliceWaits"),
    [HoldReason.RUNS]: () => i18next.t("errors:limitRuns", { limit: limits.maxRuns })
  };
  return new HoldError(reason, messages[reason]());
}

/** Midnight that began the day, on this machine's clock. */
export function startOfDay(time: Date): Date {
  return new Date(time.getFullYear(), time.getMonth(), time.getDate());
}
