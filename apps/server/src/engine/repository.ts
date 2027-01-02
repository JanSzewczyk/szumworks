import { createHash, randomUUID } from "node:crypto";
import type { FlowPlan } from "@szumworks/shared/schemas/flow";
import type {
  AgentResult,
  ConfigVersion,
  Finding,
  Outcome,
  ReviewNote,
  Run,
  RunDecision,
  RunEvent,
  RunQuestion,
  RunStep,
  RunSummary,
  RunTask
} from "@szumworks/shared/schemas/run";
import type { RunFlow, RunStepKind } from "@szumworks/shared/types/flow";
import { type DecisionKind, RunEventKind, RunStepStatus } from "@szumworks/shared/types/run";
import { MemberRole } from "@szumworks/shared/types/team";
import { isRunOpen } from "@szumworks/shared/utils/run-status";
import { and, asc, desc, eq, gte, inArray, isNull, sql, sum } from "drizzle-orm";
import type { AppDatabase } from "#db/client";
import { OPEN_STATUSES } from "#db/open-runs";
import {
  configVersions,
  reviewNotes,
  runCosts,
  runDecisions,
  runEvents,
  runEvidence,
  runOutcomes,
  runQuestions,
  runSteps,
  runs
} from "#db/schema";
import type { OpenRun } from "#engine/admission";

export type RunRow = typeof runs.$inferSelect;
export type StepRow = typeof runSteps.$inferSelect;
export type EventRow = typeof runEvents.$inferSelect;

/** Finished runs shown on the list beside all the open ones. */
const LISTED_FINISHED = 100;

/** A session's log can be very long; the whole of it is in the transcript. */
const MAX_EVENTS = 2000;

function iso(date: Date | null): string | null {
  return date?.toISOString() ?? null;
}

export function toStep(row: StepRow): RunStep {
  const {
    cacheReadTokens,
    cacheWriteTokens,
    configVersionId,
    endCommit,
    inputTokens,
    outputTokens,
    position,
    runId,
    sessionId,
    startCommit,
    ...step
  } = row;
  return {
    ...step,
    finishedAt: iso(row.finishedAt),
    startedAt: row.startedAt.toISOString(),
    tokens: { cacheRead: cacheReadTokens, cacheWrite: cacheWriteTokens, input: inputTokens, output: outputTokens }
  };
}

function toRun(row: RunRow, steps: Array<Pick<StepRow, "costUsd" | "durationMs">>): Run {
  const { publishedCommit, ...run } = row;
  return {
    ...run,
    costUsd: steps.reduce((sum, step) => sum + step.costUsd, 0),
    createdAt: row.createdAt.toISOString(),
    durationMs: steps.reduce((sum, step) => sum + (step.durationMs ?? 0), 0),
    finishedAt: iso(row.finishedAt),
    resumeAt: iso(row.resumeAt),
    updatedAt: row.updatedAt.toISOString()
  };
}

function toEvent({ runId, at, ...event }: EventRow): RunEvent {
  return { ...event, at: at.toISOString() };
}

function toQuestion({ runId, askedAt, answeredAt, ...question }: typeof runQuestions.$inferSelect): RunQuestion {
  return { ...question, answeredAt: iso(answeredAt), askedAt: askedAt.toISOString() };
}

function toOutcome({
  bugAt,
  bugNote,
  ci,
  mergeCommit,
  revertCommit,
  revertedAt
}: typeof runOutcomes.$inferSelect): Outcome {
  return { bugAt: iso(bugAt), bugNote, ci, mergeCommit, revertCommit, revertedAt: iso(revertedAt) };
}

export type NewRun = {
  baseCommit: string;
  baseRef: string;
  configVersionId: string;
  flow: RunFlow;
  flowPlan: FlowPlan | null;
  /** Its commands run in containers, now and whenever it goes on. */
  isContained?: boolean;
  modulePath: string | null;
  modulePaths: Array<string>;
  projectId: string;
  projectName: string;
  task: RunTask;
  taskId: string;
};

export type NewStep = Pick<StepRow, "kind" | "round" | "runId" | "startCommit" | "status"> & Partial<StepRow>;

export type EvidenceRow = typeof runEvidence.$inferSelect;

/** One of the steps with the same kind, module and member in the same round; the others are its earlier attempts. */
function isSameStep(
  step: Pick<StepRow, "kind" | "modulePath" | "part" | "round">,
  other: { kind: RunStepKind; modulePath?: string | null; part?: string | null; round: number }
): boolean {
  return (
    step.kind === other.kind &&
    step.round === other.round &&
    step.modulePath === (other.modulePath ?? null) &&
    step.part === (other.part ?? null)
  );
}

/** What the run is at: a step that goes on or waits, or else the last one. */
function currentOf(steps: ReadonlyArray<StepRow>): StepRow | undefined {
  return (
    steps.findLast((step) => step.status === RunStepStatus.RUNNING || step.status === RunStepStatus.WAITING) ??
    steps.at(-1)
  );
}

export type RunChange = { runId: string; event?: RunEvent };

export type RunRepository = ReturnType<typeof createRunRepository>;

/** The saved state of runs. Reads and writes throw: a run without its record must not go on. */
export function createRunRepository({ orm }: AppDatabase, now: () => Date = () => new Date()) {
  const listeners = new Set<(change: RunChange) => void>();

  function tell(change: RunChange): void {
    for (const listener of listeners) listener(change);
  }

  function steps(runId: string): Array<StepRow> {
    return orm.select().from(runSteps).where(eq(runSteps.runId, runId)).orderBy(asc(runSteps.position)).all();
  }

  function find(id: string): RunRow | null {
    return orm.select().from(runs).where(eq(runs.id, id)).get() ?? null;
  }

  return {
    addDecision(
      runId: string,
      decision: {
        isAutomatic?: boolean;
        kind: DecisionKind;
        reason: string;
        reviewMs: number;
        stepId: string | null;
        waitingMs: number;
      }
    ) {
      orm
        .insert(runDecisions)
        .values({ ...decision, at: now(), runId })
        .run();
    },

    /** An event gets its final values later; the page replaces the line with the same id. */
    addEvent(event: Omit<typeof runEvents.$inferInsert, "at" | "id">): number {
      const row = orm
        .insert(runEvents)
        .values({ ...event, at: now() })
        .returning()
        .get();
      tell({ event: toEvent(row), runId: row.runId });
      return row.id;
    },

    addEvidence(values: ReadonlyArray<Omit<typeof runEvidence.$inferInsert, "at" | "id">>): void {
      if (values.length === 0) return;
      orm
        .insert(runEvidence)
        .values(values.map((value) => ({ ...value, at: now() })))
        .run();
    },

    addFindings(step: StepRow, findings: ReadonlyArray<Finding>): void {
      if (findings.length === 0) return;
      const { id: stepId, runId } = step;
      orm
        .insert(reviewNotes)
        .values(findings.map(({ file, line, severity, text }) => ({ file, line, runId, severity, stepId, text })))
        .run();
    },

    addQuestion(step: StepRow, question: string): void {
      const { id: stepId, runId } = step;
      orm.insert(runQuestions).values({ askedAt: now(), id: randomUUID(), question, runId, stepId }).run();
    },

    addStep(values: NewStep): StepRow {
      const existing = steps(values.runId);
      const same = existing.filter((step) => isSameStep(step, values));
      const row = orm
        .insert(runSteps)
        .values({
          ...values,
          attempt: same.length + 1,
          changedFiles: [],
          id: randomUUID(),
          position: (existing.at(-1)?.position ?? 0) + 1,
          revertedFiles: [],
          startedAt: now()
        })
        .returning()
        .get();
      tell({ runId: row.runId });
      return row;
    },

    /** Returns `false` when someone else answered first. */
    answer(runId: string, questionId: string, answer: string): boolean {
      const { changes } = orm
        .update(runQuestions)
        .set({ answer, answeredAt: now() })
        .where(and(eq(runQuestions.id, questionId), eq(runQuestions.runId, runId), isNull(runQuestions.answer)))
        .run();
      if (changes > 0) tell({ runId });
      return changes > 0;
    },

    /** Commands a step ran to the end without an error, newest last. */
    commandsOf(stepId: string): Array<EventRow> {
      return orm
        .select()
        .from(runEvents)
        .where(and(eq(runEvents.stepId, stepId), eq(runEvents.kind, RunEventKind.COMMAND), eq(runEvents.exitCode, 0)))
        .orderBy(asc(runEvents.id))
        .all();
    },

    create(values: NewRun & Pick<RunRow, "status">): RunRow {
      const id = randomUUID();
      const time = now();
      return orm
        .insert(runs)
        .values({
          ...values,
          branch: `szumworks/${id.slice(0, 8)}`,
          createdAt: time,
          headCommit: values.baseCommit,
          id,
          updatedAt: time
        })
        .returning()
        .get();
    },

    decisions(runId: string): Array<RunDecision> {
      return orm
        .select()
        .from(runDecisions)
        .where(eq(runDecisions.runId, runId))
        .orderBy(asc(runDecisions.id))
        .all()
        .map(({ at, isAutomatic, kind, reason, reviewMs, stepId, waitingMs }) => ({
          at: at.toISOString(),
          isAutomatic,
          kind,
          reason,
          reviewMs,
          stepId,
          waitingMs
        }));
    },

    /** The latest events of a run, oldest first. */
    events(runId: string): Array<RunEvent> {
      return orm
        .select()
        .from(runEvents)
        .where(eq(runEvents.runId, runId))
        .orderBy(desc(runEvents.id))
        .limit(MAX_EVENTS)
        .all()
        .reverse()
        .map(toEvent);
    },

    evidence(runId: string): Array<EvidenceRow> {
      return orm.select().from(runEvidence).where(eq(runEvidence.runId, runId)).orderBy(asc(runEvidence.id)).all();
    },

    find,

    finishEvent(id: number, values: Partial<Pick<EventRow, "durationMs" | "exitCode" | "text">>): void {
      const row = orm.update(runEvents).set(values).where(eq(runEvents.id, id)).returning().get();
      if (row) tell({ event: toEvent(row), runId: row.runId });
    },

    /** Steps a killed server left running. */
    interruptRunningSteps(): void {
      orm
        .update(runSteps)
        .set({ finishedAt: now(), status: RunStepStatus.INTERRUPTED })
        .where(eq(runSteps.status, RunStepStatus.RUNNING))
        .run();
    },

    /** With `projectId`, that project's own open and newest finished runs. */
    list(projectId?: string): Array<RunSummary> {
      const ofProject = projectId === undefined ? undefined : eq(runs.projectId, projectId);
      const open = orm
        .select()
        .from(runs)
        .where(and(ofProject, inArray(runs.status, OPEN_STATUSES)))
        .orderBy(desc(runs.createdAt))
        .all();
      const finished = orm
        .select()
        .from(runs)
        .where(ofProject)
        .orderBy(desc(runs.createdAt))
        .limit(LISTED_FINISHED + open.length)
        .all()
        .filter((row) => !isRunOpen(row.status))
        .slice(0, LISTED_FINISHED);
      return [...open, ...finished].map((row) => {
        const rows = steps(row.id);
        const last = currentOf(rows);
        const question = orm
          .select()
          .from(runQuestions)
          .where(and(eq(runQuestions.runId, row.id), isNull(runQuestions.answer)))
          .orderBy(desc(runQuestions.askedAt))
          .get();
        const current =
          last && isRunOpen(row.status)
            ? {
                kind: last.kind,
                memberId: last.memberId,
                memberName: last.memberName,
                startedAt: last.startedAt.toISOString()
              }
            : null;
        const working = rows.filter((step) => step.status === RunStepStatus.RUNNING).map((step) => step.memberId);
        return {
          ...toRun(row, rows),
          crew: [...new Set(rows.flatMap((step) => (step.memberId === null ? [] : [step.memberId])))],
          currentStep: current,
          question: question?.question ?? null,
          workingIds: working.filter((id) => id !== null)
        };
      });
    },

    notes(runId: string): Array<ReviewNote> {
      return orm
        .select({ note: reviewNotes, role: runSteps.role, round: runSteps.round })
        .from(reviewNotes)
        .innerJoin(runSteps, eq(reviewNotes.stepId, runSteps.id))
        .where(eq(reviewNotes.runId, runId))
        .orderBy(asc(reviewNotes.id))
        .all()
        .map(({ note: { runId: _, ...note }, role, round }) => ({ ...note, role: role ?? MemberRole.REVIEWER, round }));
    },

    /** Runs of one task, oldest first. */
    ofTask(taskId: string): Array<RunRow> {
      return orm.select().from(runs).where(eq(runs.taskId, taskId)).orderBy(asc(runs.createdAt), sql`rowid`).all();
    },

    /** What the limits are counted from. */
    open(): Array<OpenRun> {
      return orm
        .select({ flow: runs.flow, id: runs.id, projectId: runs.projectId, status: runs.status })
        .from(runs)
        .where(inArray(runs.status, OPEN_STATUSES))
        .all()
        .map((row) => {
          const lastStep = orm
            .select({ kind: runSteps.kind, status: runSteps.status })
            .from(runSteps)
            .where(eq(runSteps.runId, row.id))
            .orderBy(desc(runSteps.position))
            .limit(1)
            .get();
          return { ...row, lastStep: lastStep ?? null };
        });
    },

    outcome(runId: string): Outcome | null {
      const row = orm.select().from(runOutcomes).where(eq(runOutcomes.runId, runId)).get();
      return row ? toOutcome(row) : null;
    },

    questions(runId: string): Array<RunQuestion> {
      return orm
        .select()
        .from(runQuestions)
        .where(eq(runQuestions.runId, runId))
        .orderBy(asc(runQuestions.askedAt), sql`rowid`)
        .all()
        .map(toQuestion);
    },

    /** The same content is the same version, so runs made alike can be compared. */
    saveConfig(content: ConfigVersion): string {
      const id = createHash("sha256").update(JSON.stringify(content)).digest("hex").slice(0, 16);
      orm.insert(configVersions).values({ content, createdAt: now(), id }).onConflictDoNothing().run();
      return id;
    },

    saveOutcome(runId: string, values: Partial<Omit<typeof runOutcomes.$inferInsert, "runId">>): void {
      orm
        .insert(runOutcomes)
        .values({ ...values, runId })
        .onConflictDoUpdate({ set: values, target: runOutcomes.runId })
        .run();
      tell({ runId });
    },

    /** Cost of every day on which something was spent, by this machine's clock. */
    spentByDay(dayOf: (at: Date) => string): { days: Map<string, number>; runs: number } {
      const rows = orm.select().from(runCosts).all();
      const days = new Map<string, number>();
      for (const { at, costUsd } of rows) days.set(dayOf(at), (days.get(dayOf(at)) ?? 0) + costUsd);
      return { days, runs: new Set(rows.map((row) => row.runId)).size };
    },

    /** Everything the runs of some tasks have cost. */
    spentOn(taskIds: ReadonlyArray<string>): number {
      const row = orm
        .select({ total: sum(runCosts.costUsd) })
        .from(runCosts)
        .innerJoin(runs, eq(runs.id, runCosts.runId))
        .where(inArray(runs.taskId, [...taskIds]))
        .get();
      return Number(row?.total ?? 0);
    },

    spentSince(from: Date): number {
      const row = orm
        .select({ total: sum(runCosts.costUsd) })
        .from(runCosts)
        .where(gte(runCosts.at, from))
        .get();
      return Number(row?.total ?? 0);
    },

    steps,

    subscribe(listener: (change: RunChange) => void): () => void {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },

    toRun: (row: RunRow): Run => toRun(row, steps(row.id)),

    /** Everything inside is saved together or not at all. */
    transaction: <T>(work: () => T): T => orm.transaction(() => work()),

    update(id: string, values: Partial<RunRow>): RunRow {
      const row = orm
        .update(runs)
        .set({ ...values, updatedAt: now() })
        .where(eq(runs.id, id))
        .returning()
        .get();
      tell({ runId: id });
      return row;
    },

    updateStep(id: string, values: Partial<StepRow> & { result?: AgentResult | null }): StepRow {
      const row = orm.transaction((tx) => {
        if (values.costUsd !== undefined) {
          const before = tx.select().from(runSteps).where(eq(runSteps.id, id)).get();
          const costUsd = values.costUsd - (before?.costUsd ?? 0);
          if (before && costUsd > 0) {
            tx.insert(runCosts).values({ at: now(), costUsd, runId: before.runId, stepId: id }).run();
          }
        }
        return tx.update(runSteps).set(values).where(eq(runSteps.id, id)).returning().get();
      });
      tell({ runId: row.runId });
      return row;
    },

    withStatus(statuses: ReadonlyArray<RunRow["status"]>): Array<RunRow> {
      return orm
        .select()
        .from(runs)
        .where(inArray(runs.status, [...statuses]))
        .all();
    }
  };
}

/** The last step of a kind, which is the one that counts. */
export function lastOf(steps: ReadonlyArray<StepRow>, kind: RunStepKind): StepRow | undefined {
  return steps.findLast((step) => step.kind === kind);
}
