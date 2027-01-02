import { randomUUID } from "node:crypto";
import {
  type Evaluation,
  EvaluationStatus,
  type Trial,
  TrialOutcome,
  type Variant,
  type VariantResult
} from "@szumworks/shared/evaluation";
import { and, asc, desc, eq, isNull } from "drizzle-orm";
import type { AppDatabase } from "#db/client";
import { evalTrials, evaluations } from "#db/schema";

export type EvaluationRow = typeof evaluations.$inferSelect;
export type TrialRow = typeof evalTrials.$inferSelect;

/** What a trial that has not been made looks like. */
export const UNTRIED = {
  costUsd: 0,
  durationMs: 0,
  gate: null,
  judgement: null,
  outcome: null,
  reason: null,
  rounds: 0,
  runId: null,
  startedAt: null,
  tests: null,
  userVerdict: null
} as const satisfies Partial<TrialRow>;

const COUNTED = new Set<TrialOutcome | null>([TrialOutcome.ASKED, TrialOutcome.FAILED, TrialOutcome.PASSED]);

function mean(values: ReadonlyArray<number>): number | null {
  return values.length === 0 ? null : values.reduce((sum, value) => sum + value, 0) / values.length;
}

/** The one place where trials become the numbers of a variant. */
export function resultOf(trials: ReadonlyArray<TrialRow>): VariantResult {
  const counted = trials.filter((trial) => COUNTED.has(trial.outcome));
  return {
    costUsd: mean(counted.map((trial) => trial.costUsd)),
    counted: counted.length,
    durationMs: mean(counted.map((trial) => trial.durationMs)),
    passed: counted.filter((trial) => trial.outcome === TrialOutcome.PASSED).length,
    rounds: mean(counted.map((trial) => trial.rounds))
  };
}

/** Only trials the judge had a say in: where tests decided, there is nothing of its to compare. */
export function agreementOf(trials: ReadonlyArray<TrialRow>): Evaluation["agreement"] {
  const both = trials.filter((trial) => trial.judgement !== null && trial.userVerdict !== null);
  const agreed = both.filter(
    (trial) => trial.judgement?.criteria.every((item) => item.met) === trial.userVerdict
  ).length;
  return { agreed, trials: both.length };
}

export function toTrial({ evaluationId, judgeCostUsd, position, startedAt, ...row }: TrialRow): Trial {
  return { ...row, startedAt: startedAt?.toISOString() ?? null };
}

export function toEvaluation(row: EvaluationRow, trials: ReadonlyArray<TrialRow>, spentUsd: number): Evaluation {
  const { choice, configVersionId, createdAt, finishedAt, sourcesDigest, variants, ...rest } = row;
  return {
    ...rest,
    agreement: agreementOf(trials),
    choice: choice && {
      at: choice.at,
      kind: choice.kind,
      note: choice.note,
      undoneAt: choice.undoneAt,
      variant: choice.variant
    },
    createdAt: createdAt.toISOString(),
    done: trials.filter((trial) => trial.outcome !== null).length,
    finishedAt: finishedAt?.toISOString() ?? null,
    spentUsd,
    total: trials.length,
    variants: variants.map(
      ({ changes, input, memberName }, index): Variant => ({
        changes,
        input,
        memberName,
        result: resultOf(trials.filter((trial) => trial.variant === index))
      })
    )
  };
}

export type EvaluationRepository = ReturnType<typeof createEvaluationRepository>;

export function createEvaluationRepository({ orm }: AppDatabase) {
  function trials(evaluationId: string): Array<TrialRow> {
    return orm
      .select()
      .from(evalTrials)
      .where(eq(evalTrials.evaluationId, evaluationId))
      .orderBy(asc(evalTrials.position))
      .all();
  }

  return {
    create(
      values: Omit<EvaluationRow, "choice" | "finishedAt" | "id" | "status" | "stopDetail" | "stopReason">,
      order: ReadonlyArray<Pick<TrialRow, "caseId" | "number" | "title" | "variant">>
    ): EvaluationRow {
      return orm.transaction((tx) => {
        const row = tx
          .insert(evaluations)
          .values({ ...values, id: randomUUID(), status: EvaluationStatus.RUNNING })
          .returning()
          .get();
        for (const [index, trial] of order.entries()) {
          tx.insert(evalTrials)
            .values({ ...trial, evaluationId: row.id, id: randomUUID(), position: index + 1 })
            .run();
        }
        return row;
      });
    },

    find(id: string): EvaluationRow | null {
      return orm.select().from(evaluations).where(eq(evaluations.id, id)).get() ?? null;
    },

    findTrial(id: string): TrialRow | null {
      return orm.select().from(evalTrials).where(eq(evalTrials.id, id)).get() ?? null;
    },

    list(): Array<EvaluationRow> {
      return orm.select().from(evaluations).orderBy(desc(evaluations.createdAt)).all();
    },

    /** The first trial without a result. */
    next(evaluationId: string): TrialRow | null {
      return (
        orm
          .select()
          .from(evalTrials)
          .where(and(eq(evalTrials.evaluationId, evaluationId), isNull(evalTrials.outcome)))
          .orderBy(asc(evalTrials.position))
          .limit(1)
          .get() ?? null
      );
    },

    remove(id: string): void {
      orm.delete(evaluations).where(eq(evaluations.id, id)).run();
    },

    /** Trials that say nothing are made again. */
    renew(evaluationId: string): void {
      const isVoid = and(eq(evalTrials.evaluationId, evaluationId), eq(evalTrials.outcome, TrialOutcome.VOID));
      orm.update(evalTrials).set(UNTRIED).where(isVoid).run();
    },

    trials,

    update(id: string, values: Partial<EvaluationRow>): EvaluationRow {
      return orm.update(evaluations).set(values).where(eq(evaluations.id, id)).returning().get();
    },

    updateTrial(id: string, values: Partial<TrialRow>): TrialRow {
      return orm.update(evalTrials).set(values).where(eq(evalTrials.id, id)).returning().get();
    }
  };
}
