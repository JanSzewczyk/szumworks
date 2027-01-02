import { setTimeout as delay } from "node:timers/promises";
import type { Judgement } from "@szumworks/shared/schemas/evaluation";
import type { GateStep, Project } from "@szumworks/shared/schemas/project";
import type { Failure } from "@szumworks/shared/schemas/run";
import { StopReason, TrialOutcome } from "@szumworks/shared/types/evaluation";
import { StepStatus } from "@szumworks/shared/types/project";
import { FailureCode, RunStatus } from "@szumworks/shared/types/run";
import type { MemberModel } from "@szumworks/shared/types/team";
import { prepareSteps } from "@szumworks/shared/utils/gate-steps";
import type { AgentEnd, AgentRunner } from "#adapters/agent-runner";
import type { RunRow } from "#engine/repository";
import { readPatch } from "#engine/worktree";
import { type Bench, isGreen } from "#evals/bench";
import { judge } from "#evals/judge";
import type { CaseRow, Lab } from "#evals/lab";
import type { CaseStore } from "#evals/store";

/** When Claude does not say when the limit ends. */
const UNKNOWN_LIMIT_MS = 30 * 60_000;

export type Score = {
  outcome: TrialOutcome;
  gate: boolean | null;
  judgement: Judgement | null;
  reason: Failure | null;
  tests: Array<GateStep> | null;
  /** The same would stop every other trial too. */
  halt: StopReason | null;
};

const NOTHING: Score = {
  gate: null,
  halt: null,
  judgement: null,
  outcome: TrialOutcome.FAILED,
  reason: null,
  tests: null
};

/** Ends that say something about the computer or the connection, and nothing about the variant. */
const NOT_ITS_FAULT = new Set<FailureCode>([
  FailureCode.AGENT_FAILED,
  FailureCode.BASELINE_RED,
  FailureCode.INTERNAL,
  FailureCode.PLUGIN_MISSING,
  FailureCode.PREPARE_FAILED,
  FailureCode.SIGNED_OUT,
  FailureCode.TEAM_CHANGED,
  FailureCode.WORKTREE_FAILED
]);

const STOPS_EVERYTHING = new Set<FailureCode>([
  FailureCode.PLUGIN_MISSING,
  FailureCode.SIGNED_OUT,
  FailureCode.TEAM_CHANGED
]);

/** A run that did not get as far as a change to approve. */
function scoreOfFailure(failure: Failure | null, isCut: boolean): Score {
  const reason = failure ?? { code: FailureCode.INTERNAL, detail: "" };
  if (isCut) return { ...NOTHING, halt: StopReason.BUDGET, outcome: TrialOutcome.VOID, reason };
  if (!NOT_ITS_FAULT.has(reason.code)) return { ...NOTHING, reason };
  const halt = STOPS_EVERYTHING.has(reason.code) ? StopReason.ERROR : null;
  return { ...NOTHING, halt, outcome: TrialOutcome.VOID, reason };
}

const JUDGE_FAILURES: Partial<Record<AgentEnd["kind"], FailureCode>> = {
  limit: FailureCode.COST_LIMIT,
  "no-result": FailureCode.INVALID_RESULT,
  "signed-out": FailureCode.SIGNED_OUT
};

/** A trial without a judgement has no result: the variant did its part. */
function unjudged(end: AgentEnd, isCut: boolean): Pick<Score, "halt" | "outcome" | "reason"> {
  const code = JUDGE_FAILURES[end.kind] ?? FailureCode.AGENT_FAILED;
  const halt = isCut ? StopReason.BUDGET : code === FailureCode.SIGNED_OUT ? StopReason.ERROR : null;
  return { halt, outcome: TrialOutcome.VOID, reason: { code, detail: "detail" in end ? end.detail : "" } };
}

export function createScoring({
  agents,
  bench,
  dataDir,
  hidden,
  lab,
  store
}: {
  agents: AgentRunner;
  bench: Bench;
  dataDir: string;
  hidden(): ReadonlyArray<string>;
  lab: Lab;
  store: CaseStore;
}) {
  return {
    /**
     * Scores the change of a run. First the project's checks with the tests its agents never saw, in a checkout they
     * never touched. Then a model, and only about the criteria no hidden test proves.
     */
    async score(
      run: RunRow,
      {
        evalCase,
        isCut,
        judgeModel,
        onJudged,
        project,
        repo,
        signal
      }: {
        evalCase: CaseRow;
        isCut(): boolean;
        judgeModel: MemberModel;
        onJudged(costUsd: number): void;
        project: Project;
        repo: string;
        signal: AbortSignal;
      }
    ): Promise<Score> {
      if (run.status === RunStatus.WAITING_ANSWER) return { ...NOTHING, outcome: TrialOutcome.ASKED };
      if (run.status !== RunStatus.WAITING_DECISION) return scoreOfFailure(run.failure, isCut());
      const [detailsError, details] = lab.engine.details(run.id);
      if (detailsError) throw detailsError;
      if (!details.canApprove) return { ...NOTHING, gate: false };

      const at = { commit: run.headCommit, name: `trial-${evalCase.id}`, repo };
      const [error, score] = await bench.withCheckout<Score>(at, async (tree) => {
        const [testsError] = await store.placeTests(evalCase.id, tree.folder, evalCase.tests);
        if (testsError) return [testsError, null];
        const tests = await bench.check(tree, run.headCommit, project, signal);
        const done = { ...NOTHING, gate: true, tests };
        if (prepareSteps(project).length > 0 && tests[0]?.status === StepStatus.FAILED) {
          const reason = { code: FailureCode.PREPARE_FAILED, detail: tests[0].output };
          return [null, { ...done, outcome: TrialOutcome.VOID, reason }];
        }
        if (!isGreen(tests)) return [null, done];
        const open = evalCase.task.criteria.map((_, index) => index + 1).filter((it) => !evalCase.covered.includes(it));
        if (open.length === 0) return [null, { ...done, outcome: TrialOutcome.PASSED }];

        /** The judge looks at the change and not at the tests that were put into it. */
        const [resetError] = await bench.reset(tree, run.headCommit);
        if (resetError) return [resetError, null];
        const [patchError, diff] = await readPatch(tree, run.baseCommit, run.headCommit);
        if (patchError) return [patchError, null];
        while (!signal.aborted) {
          const judged = await judge({
            agents,
            base: run.baseCommit,
            criteria: open,
            dataDir,
            diff,
            folder: tree.folder,
            hidden: hidden(),
            model: judgeModel,
            onSpent: onJudged,
            project: { ...project, path: repo },
            signal,
            task: run.task,
            transcriptPath: `${run.id}/judge.jsonl`,
            transcriptsDir: lab.transcriptsDir
          });
          if ("judgement" in judged) {
            const isMet = judged.judgement.criteria.every((item) => item.met);
            const outcome = isMet ? TrialOutcome.PASSED : TrialOutcome.FAILED;
            return [null, { ...done, judgement: judged.judgement, outcome }];
          }
          if (judged.end.kind !== "usage-limit") return [null, { ...done, ...unjudged(judged.end, isCut()) }];
          const until = judged.end.resetsAt?.getTime() ?? Date.now() + UNKNOWN_LIMIT_MS;
          await delay(Math.max(60_000, until - Date.now()), null, { signal }).catch(() => undefined);
        }
        return [null, { ...done, outcome: TrialOutcome.VOID }];
      });
      if (!error) return score;
      return scoreOfFailure({ code: FailureCode.WORKTREE_FAILED, detail: error.message }, false);
    }
  };
}
