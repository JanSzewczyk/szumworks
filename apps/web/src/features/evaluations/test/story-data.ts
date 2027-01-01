import type { EvalCase, Evaluation, Trial, Variant } from "@szumworks/shared/schemas/evaluation";

const AT = "2026-03-02T10:00:00.000Z";

export function evalCase(values: Partial<EvalCase> = {}): EvalCase {
  return {
    baseCommit: "a1b2c3d",
    covered: [1],
    createdAt: AT,
    flow: "task",
    id: "case",
    isSolved: true,
    projectId: "store",
    projectName: "store",
    runCostUsd: 0.4,
    runId: "run",
    set: "regression",
    state: "ready",
    stateDetail: "",
    task: {
      criteria: ["The total includes tax."],
      description: "",
      kind: "task",
      line: "features",
      localOnly: false,
      memberId: null,
      parentId: null,
      parts: [],
      title: "Add tax"
    },
    tests: ["src/cart.test.ts"],
    ...values
  };
}

export function variant(values: Partial<Variant> = {}): Variant {
  return {
    changes: [],
    input: { kind: "current" },
    memberName: null,
    result: { costUsd: 0.5, counted: 4, durationMs: 90_000, passed: 2, rounds: 1.5 },
    ...values
  };
}

export const HAIKU_VARIANT = variant({
  changes: [{ from: "sonnet", name: "Developer", part: "model", to: "haiku" }],
  input: { kind: "member", memberId: "dev", model: "haiku" },
  memberName: "Developer",
  result: { costUsd: 0.12, counted: 4, durationMs: 60_000, passed: 3, rounds: 1 }
});

export function evaluation(values: Partial<Evaluation> = {}): Evaluation {
  return {
    agreement: { agreed: 0, trials: 0 },
    budgetUsd: 5,
    choice: null,
    createdAt: AT,
    done: 4,
    finishedAt: null,
    id: "evaluation",
    judgeModel: "sonnet",
    projectId: "store",
    projectName: "store",
    set: "regression",
    spentUsd: 1.25,
    status: "running",
    stopDetail: "",
    stopReason: null,
    total: 8,
    trials: 2,
    variants: [variant(), HAIKU_VARIANT],
    ...values
  };
}

export function trial(values: Partial<Trial> = {}): Trial {
  return {
    caseId: "case",
    costUsd: 0.2,
    durationMs: 60_000,
    gate: true,
    id: "trial",
    judgement: {
      criteria: [{ criterion: 2, evidence: "src/cart.ts rounds to cents.", met: true }],
      transcriptPath: "run/judge.jsonl"
    },
    number: 1,
    outcome: "passed",
    reason: null,
    rounds: 1,
    runId: "run",
    startedAt: AT,
    tests: [
      { command: "npm test", cwd: ".", durationMs: 900, exitCode: 0, module: null, output: "", status: "passed" }
    ],
    title: "Add tax",
    userVerdict: null,
    variant: 0,
    ...values
  };
}
