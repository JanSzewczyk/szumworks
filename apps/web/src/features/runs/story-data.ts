import type { GateStep } from "@szumworks/shared/schemas/project";
import type { Run, RunDetails, RunEvent, RunEvidence, RunStep } from "@szumworks/shared/schemas/run";

const AT = "2026-03-02T10:00:00.000Z";

export function gateStep(values: Partial<GateStep> = {}): GateStep {
  return {
    command: "npm test",
    cwd: ".",
    durationMs: 4200,
    exitCode: 0,
    module: null,
    output: "",
    status: "passed",
    ...values
  };
}

export function runStep(values: Partial<RunStep> = {}): RunStep {
  return {
    attempt: 1,
    changedFiles: [],
    costUsd: 0,
    durationMs: 12_000,
    failure: null,
    finishedAt: AT,
    gate: null,
    id: [values.kind ?? "build", values.modulePath, values.part, values.round ?? 0, values.attempt ?? 1]
      .filter((item) => item !== null && item !== undefined)
      .join("-"),
    kind: "build",
    memberId: null,
    memberName: null,
    memberVersion: null,
    model: null,
    modulePath: null,
    part: null,
    result: null,
    revertedFiles: [],
    role: null,
    round: 0,
    startedAt: AT,
    status: "passed",
    tokens: { cacheRead: 0, cacheWrite: 0, input: 0, output: 0 },
    transcriptPath: null,
    turns: 0,
    ...values
  };
}

export function run(values: Partial<Run> = {}): Run {
  return {
    baseCommit: "1111111",
    baseRef: "origin/main",
    branch: "szumworks/5a3133e0",
    ci: null,
    configVersionId: "config",
    costUsd: 0.42,
    createdAt: AT,
    durationMs: 90_000,
    failure: null,
    finishedAt: null,
    flow: "task",
    flowPlan: null,
    headCommit: "2222222",
    id: "run",
    isContained: false,
    isToolPatch: null,
    modulePath: null,
    modulePaths: [],
    projectId: "project",
    projectName: "store",
    prUrl: null,
    resumeAt: null,
    status: "waiting-decision",
    task: {
      criteria: ["The total multiplies every price by its quantity"],
      description: "The cart ignores quantities today.",
      kind: "task",
      line: "features",
      localOnly: false,
      memberId: null,
      parentId: null,
      parts: [],
      title: "Count quantities in the cart"
    },
    taskId: "task",
    updatedAt: AT,
    ...values
  };
}

export function runEvent(values: Partial<RunEvent> = {}): RunEvent {
  return {
    at: AT,
    command: null,
    durationMs: null,
    exitCode: null,
    id: 1,
    kind: "message",
    stepId: "build-0-1",
    text: "",
    tool: null,
    ...values
  };
}

/** A change that was built and reviewed. */
export const STEPS: Array<RunStep> = [
  runStep({ kind: "prepare" }),
  runStep({ gate: [gateStep()], kind: "baseline" }),
  runStep({
    costUsd: 0.31,
    kind: "build",
    memberId: "developer",
    memberName: "Developer",
    model: "sonnet",
    role: "developer",
    tokens: { cacheRead: 12_000, cacheWrite: 800, input: 400, output: 2100 },
    turns: 7
  }),
  runStep({ gate: [gateStep()], kind: "gate" }),
  runStep({
    costUsd: 0.11,
    kind: "review",
    memberId: "reviewer",
    memberName: "Reviewer",
    model: "haiku",
    result: {
      changedFiles: [],
      criteria: [{ criterion: 1, evidence: "total.test.js multiplies two prices and passes.", met: true, proofs: [] }],
      findings: [],
      notes: "No objections.",
      question: null,
      status: "done"
    },
    role: "reviewer",
    turns: 2
  })
];

/** A test the server has found in the change and the gate has run. */
export function proof(values: Partial<RunEvidence> = {}): RunEvidence {
  return {
    criterion: 1,
    id: 1,
    isValid: true,
    kind: "test",
    name: "multiplies every price by its quantity",
    ref: "src/cart/total.test.js",
    stepId: "review-0-1",
    text: "",
    ...values
  };
}

export function runDetails(values: Partial<RunDetails> = {}): RunDetails {
  return {
    canApprove: true,
    cards: [],
    decisions: [],
    documents: [],
    evidence: [proof()],
    hold: null,
    notes: [],
    outcome: null,
    questions: [],
    repository: "acme/store",
    run: run(),
    steps: STEPS,
    ...values
  };
}
