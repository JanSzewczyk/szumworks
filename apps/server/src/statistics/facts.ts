import type { ConfigVersion } from "@szumworks/shared/schemas/run";
import { RunFlow, RunStepKind } from "@szumworks/shared/types/flow";
import { LineKind } from "@szumworks/shared/types/project";
import { DecisionKind, RunStatus, RunStepStatus } from "@szumworks/shared/types/run";
import { ChangeClass } from "@szumworks/shared/types/statistics";
import { flowStep, makesChange } from "@szumworks/shared/utils/flow";
import { asc } from "drizzle-orm";
import type { AppDatabase } from "#db/client";
import { configVersions, reviewNotes, runDecisions, runOutcomes, runSteps, runs } from "#db/schema";

type RunRow = typeof runs.$inferSelect;
type StepRow = typeof runSteps.$inferSelect;
type NoteRow = typeof reviewNotes.$inferSelect;
type DecisionRow = typeof runDecisions.$inferSelect;
type OutcomeRow = typeof runOutcomes.$inferSelect;

/** Everything recorded about one run that a measure may look at. */
export type Fact = {
  run: RunRow;
  steps: Array<StepRow>;
  notes: Array<NoteRow>;
  decisions: Array<DecisionRow>;
  outcome: OutcomeRow | null;
  costUsd: number;
};

export type Facts = { all: Array<Fact>; configs: Map<string, { content: ConfigVersion; createdAt: Date }> };

function groupBy<T>(rows: ReadonlyArray<T>, keyOf: (row: T) => string): Map<string, Array<T>> {
  const groups = new Map<string, Array<T>>();
  for (const row of rows) {
    const group = groups.get(keyOf(row));
    if (group) group.push(row);
    else groups.set(keyOf(row), [row]);
  }
  return groups;
}

/** Oldest run first. Throws like every read of a repository. */
export function loadFacts({ orm }: AppDatabase): Facts {
  function ofRun(row: { runId: string }): string {
    return row.runId;
  }
  const steps = groupBy(orm.select().from(runSteps).orderBy(asc(runSteps.position)).all(), ofRun);
  const notes = groupBy(orm.select().from(reviewNotes).orderBy(asc(reviewNotes.id)).all(), ofRun);
  const decisions = groupBy(orm.select().from(runDecisions).orderBy(asc(runDecisions.id)).all(), ofRun);
  const outcomes = new Map(
    orm
      .select()
      .from(runOutcomes)
      .all()
      .map((row) => [row.runId, row])
  );
  return {
    all: orm
      .select()
      .from(runs)
      .orderBy(asc(runs.createdAt))
      .all()
      .map((run) => {
        const own = steps.get(run.id) ?? [];
        return {
          costUsd: own.reduce((sum, step) => sum + step.costUsd, 0),
          decisions: decisions.get(run.id) ?? [],
          notes: notes.get(run.id) ?? [],
          outcome: outcomes.get(run.id) ?? null,
          run,
          steps: own
        };
      }),
    configs: new Map(
      orm
        .select()
        .from(configVersions)
        .all()
        .map(({ content, createdAt, id }) => [id, { content, createdAt }])
    )
  };
}

/** Ended, or standing still until the user does something about it. Work under way is in no number yet. */
const SETTLED = new Set<RunStatus>([
  RunStatus.BLOCKED,
  RunStatus.CLOSED,
  RunStatus.DISCARDED,
  RunStatus.MERGED,
  RunStatus.PLANNED,
  RunStatus.REPORTED,
  RunStatus.STOPPED
]);

export function isSettled({ run }: Fact): boolean {
  return SETTLED.has(run.status);
}

/** A change, or the lack of one that was asked for. An update that found everything up to date is neither. */
export function isChange({ run }: Fact): boolean {
  return makesChange(run.flow) && run.status !== RunStatus.REPORTED;
}

/** Approved by the user and merged. Until the merge an approval can still be taken back. */
export function isApproved({ run }: Fact): boolean {
  return run.status === RunStatus.MERGED;
}

/** It got as far as the user, so there was something to approve. */
export function wasShown(fact: Fact): boolean {
  return fact.steps.some((step) => step.kind === RunStepKind.DECISION);
}

/** Where the user has a finished change in front of them. Anything else is about a document or a run that got stuck. */
const SHOWN = new Set<RunStepKind>([RunStepKind.DECISION, RunStepKind.PUBLISH]);

/** Approved by the server under level 2. It says nothing about what the user thinks of the change. */
export function isAutomatic({ decisions }: Fact): boolean {
  return decisions.some((decision) => decision.isAutomatic);
}

/** What the user decided about the change itself. Old decisions name no step. */
export function changeDecisions({ decisions, steps }: Fact): Array<DecisionRow> {
  const kinds = new Map(steps.map((step) => [step.id, step.kind]));
  return decisions.filter(({ isAutomatic: isServers, stepId }) => {
    if (isServers) return false;
    const kind = stepId === null ? undefined : kinds.get(stepId);
    return kind === undefined || SHOWN.has(kind);
  });
}

export const VERDICTS = new Set<RunStepKind>([RunStepKind.VERIFY, RunStepKind.REVIEW, RunStepKind.QA]);

/** The last round in which the change was judged. */
function lastVerdicts(steps: ReadonlyArray<StepRow>): Array<StepRow> {
  const judged = steps.filter((step) => VERDICTS.has(step.kind) && step.result);
  return judged.filter((step) => step.round === judged.at(-1)?.round);
}

/**
 * Whether the change was merged exactly as the user first saw it. This is what automatic merging is
 * allowed by, so everything that says otherwise counts: a change sent back at any time, also after publishing, an
 * objection left open, commits someone added to the pull request by hand.
 *
 * `null` when it cannot be told: nobody has asked GitHub yet whether the pull request ended as it was published.
 */
export function isWithoutFixes(fact: Fact): boolean | null {
  if (!isApproved(fact)) return false;
  const wasSentBack = changeDecisions(fact).some((decision) => decision.kind === DecisionKind.SEND_BACK);
  const hasObjection = lastVerdicts(fact.steps).some((step) => step.status === RunStepStatus.FAILED);
  if (wasSentBack || hasObjection) return false;
  const isEdited = fact.outcome?.isEdited ?? null;
  return isEdited === null ? null : !isEdited;
}

export function classOf({ run }: Fact): ChangeClass {
  if (run.isToolPatch) return ChangeClass.DEV_TOOLS;
  /** An update of the tools that turned out to hold more than that. */
  if (run.flow === RunFlow.DEPENDENCIES || run.flow === RunFlow.DEV_TOOLS) return ChangeClass.DEPENDENCIES;
  const classes = {
    [LineKind.DISCOVERY]: ChangeClass.DISCOVERY,
    [LineKind.FEATURES]: ChangeClass.FEATURES,
    [LineKind.MAINTENANCE]: ChangeClass.MAINTENANCE
  };
  return classes[run.task.line];
}

/** Rounds of fixes, whoever asked for them. */
export function roundsOf(steps: ReadonlyArray<StepRow>): number {
  return new Set(steps.filter((step) => step.kind === RunStepKind.FIXES).map((step) => step.round)).size;
}

/** Time of work, without waiting. Members who work at the same time take as long as the slowest of them. */
export function workMs({ run, steps }: Fact): number {
  const parallel = new Map<string, number>();
  let total = 0;
  for (const { durationMs, kind, round } of steps) {
    if (flowStep(run, kind)?.isParallel) {
      const key = `${kind}:${round}`;
      parallel.set(key, Math.max(parallel.get(key) ?? 0, durationMs ?? 0));
    } else if (flowStep(run, kind)?.actor !== "user") {
      total += durationMs ?? 0;
    }
  }
  return total + [...parallel.values()].reduce((sum, value) => sum + value, 0);
}
