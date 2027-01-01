import { GateStepSchema, LineKind } from "@szumworks/shared/project";
import { MemberModel, MemberRole } from "@szumworks/shared/team";
import i18next from "i18next";
import { z } from "zod";

/** Which steps a run goes through. Stage 5 adds the flow of a feature. */
export const RunFlow = { TASK: "task" } as const;

export type RunFlow = (typeof RunFlow)[keyof typeof RunFlow];

export const RunStepKind = {
  BASELINE: "baseline",
  BUILD: "build",
  DECISION: "decision",
  FIXES: "fixes",
  GATE: "gate",
  PREPARE: "prepare",
  PUBLISH: "publish",
  REVIEW: "review",
  TESTS: "tests"
} as const;

export type RunStepKind = (typeof RunStepKind)[keyof typeof RunStepKind];

/** The steps in the order a run meets them. Biome sorts the keys above. */
export const RUN_STEPS: ReadonlyArray<RunStepKind> = [
  RunStepKind.PREPARE,
  RunStepKind.BASELINE,
  RunStepKind.BUILD,
  RunStepKind.TESTS,
  RunStepKind.GATE,
  RunStepKind.REVIEW,
  RunStepKind.FIXES,
  RunStepKind.DECISION,
  RunStepKind.PUBLISH
];

/** Rounds of fixes the factory does by itself before it asks the user. */
export const MAX_FIX_ROUNDS = 2;

export const RunStatus = {
  BLOCKED: "blocked",
  /** The pull request was closed on GitHub without merging. */
  CLOSED: "closed",
  DISCARDED: "discarded",
  MERGED: "merged",
  /** The pull request is open and waits for CI and for the user. */
  PUBLISHED: "published",
  RUNNING: "running",
  STOPPED: "stopped",
  WAITING_ANSWER: "waiting-answer",
  WAITING_DECISION: "waiting-decision",
  /** GitHub does not answer; publishing is tried again. */
  WAITING_GITHUB: "waiting-github",
  /** The Claude subscription's limit is used up until `resumeAt`. */
  WAITING_LIMIT: "waiting-limit"
} as const;

export type RunStatus = (typeof RunStatus)[keyof typeof RunStatus];

const FINISHED = new Set<RunStatus>([RunStatus.MERGED, RunStatus.DISCARDED, RunStatus.CLOSED]);

/** An open run holds its task, its worktree and its branch. */
export function isRunOpen(status: RunStatus): boolean {
  return !FINISHED.has(status);
}

export const RunStepStatus = {
  FAILED: "failed",
  /** Cut short by a stop, a restart or a used-up subscription limit. */
  INTERRUPTED: "interrupted",
  PASSED: "passed",
  RUNNING: "running",
  SKIPPED: "skipped",
  /** Waits for the user or for GitHub. */
  WAITING: "waiting"
} as const;

export type RunStepStatus = (typeof RunStepStatus)[keyof typeof RunStepStatus];

/** Why a run does not go on. Codes, so the interface can say it in either language. */
export const FailureCode = {
  AGENT_BLOCKED: "agent-blocked",
  AGENT_FAILED: "agent-failed",
  BASELINE_RED: "baseline-red",
  COST_LIMIT: "cost-limit",
  INTERNAL: "internal",
  INVALID_RESULT: "invalid-result",
  NO_CHANGES: "no-changes",
  PLUGIN_MISSING: "plugin-missing",
  PREPARE_FAILED: "prepare-failed",
  PUBLISH_FAILED: "publish-failed",
  SIGNED_OUT: "signed-out",
  TEAM_CHANGED: "team-changed",
  TIME_LIMIT: "time-limit",
  TURN_LIMIT: "turn-limit",
  WORKTREE_FAILED: "worktree-failed"
} as const;

export type FailureCode = (typeof FailureCode)[keyof typeof FailureCode];

/** `detail` is what a tool said or a name, never a sentence of the app. */
export const FailureSchema = z.object({ code: z.enum(FailureCode), detail: z.string() });

export type Failure = z.infer<typeof FailureSchema>;

export const AgentStatus = { BLOCKED: "blocked", DONE: "done", QUESTION: "question" } as const;

export type AgentStatus = (typeof AgentStatus)[keyof typeof AgentStatus];

export const FindingSeverity = { BLOCKING: "blocking", MINOR: "minor" } as const;

export type FindingSeverity = (typeof FindingSeverity)[keyof typeof FindingSeverity];

export const FindingSchema = z.object({
  file: z.string().nullable(),
  line: z.number().int().nullable(),
  severity: z.enum(FindingSeverity),
  text: z.string()
});

export type Finding = z.infer<typeof FindingSchema>;

export const CriterionEvidenceSchema = z.object({
  /** Number of the criterion in the task, from 1. */
  criterion: z.number().int(),
  evidence: z.string(),
  met: z.boolean()
});

export type CriterionEvidence = z.infer<typeof CriterionEvidenceSchema>;

/** What every member returns, whatever its role and base. The descriptions reach the model. */
export const AgentResultSchema = z.object({
  changedFiles: z.array(z.string()).describe("Paths you changed, relative to the repository root."),
  criteria: z
    .array(CriterionEvidenceSchema)
    .describe("One entry per acceptance criterion you can judge, with concrete evidence: a test, a file or an output."),
  findings: z
    .array(FindingSchema)
    .describe("Problems found. Use `blocking` only for what must be fixed before the change is accepted."),
  notes: z.string().describe("A short summary of what you did or found."),
  question: z
    .string()
    .nullable()
    .describe("Set only with status `question`: the one decision you need from the user before you can go on."),
  status: z
    .enum(AgentStatus)
    .describe("`done` when the work is finished, `question` to ask the user, `blocked` when it cannot be done.")
});

export type AgentResult = z.infer<typeof AgentResultSchema>;

export const TokensSchema = z.object({
  cacheRead: z.number().int(),
  cacheWrite: z.number().int(),
  input: z.number().int(),
  output: z.number().int()
});

export type Tokens = z.infer<typeof TokensSchema>;

export const RunStepSchema = z.object({
  /** Counts restarts of the same step, from 1. */
  attempt: z.number().int(),
  /** Files that differ from the start of the step, as git sees them. */
  changedFiles: z.array(z.string()),
  costUsd: z.number(),
  durationMs: z.number().nullable(),
  failure: FailureSchema.nullable(),
  finishedAt: z.iso.datetime().nullable(),
  gate: z.array(GateStepSchema).nullable(),
  id: z.string(),
  kind: z.enum(RunStepKind),
  memberId: z.string().nullable(),
  memberName: z.string().nullable(),
  memberVersion: z.number().int().nullable(),
  model: z.string().nullable(),
  result: AgentResultSchema.nullable(),
  /** Files the member changed outside what it may change; the server put them back. */
  revertedFiles: z.array(z.string()),
  role: z.enum(MemberRole).nullable(),
  /** 0 for the first pass, then the round of fixes the step belongs to. */
  round: z.number().int(),
  startedAt: z.iso.datetime(),
  status: z.enum(RunStepStatus),
  tokens: TokensSchema,
  transcriptPath: z.string().nullable(),
  turns: z.number().int()
});

export type RunStep = z.infer<typeof RunStepSchema>;

export const RunEventKind = { COMMAND: "command", MESSAGE: "message", REFUSED: "refused", TOOL: "tool" } as const;

export type RunEventKind = (typeof RunEventKind)[keyof typeof RunEventKind];

export const RunEventSchema = z.object({
  at: z.iso.datetime(),
  command: z.string().nullable(),
  durationMs: z.number().nullable(),
  exitCode: z.number().int().nullable(),
  id: z.number().int(),
  kind: z.enum(RunEventKind),
  stepId: z.string(),
  text: z.string(),
  tool: z.string().nullable()
});

export type RunEvent = z.infer<typeof RunEventSchema>;

export const ReviewNoteSchema = FindingSchema.extend({
  id: z.number().int(),
  role: z.enum(MemberRole),
  round: z.number().int(),
  stepId: z.string()
});

export type ReviewNote = z.infer<typeof ReviewNoteSchema>;

export const RunQuestionSchema = z.object({
  answer: z.string().nullable(),
  answeredAt: z.iso.datetime().nullable(),
  askedAt: z.iso.datetime(),
  id: z.string(),
  question: z.string(),
  stepId: z.string()
});

export type RunQuestion = z.infer<typeof RunQuestionSchema>;

export const DecisionKind = { APPROVE: "approve", DISCARD: "discard", MERGE: "merge", SEND_BACK: "send-back" } as const;

export type DecisionKind = (typeof DecisionKind)[keyof typeof DecisionKind];

export const RunDecisionSchema = z.object({
  at: z.iso.datetime(),
  kind: z.enum(DecisionKind),
  reason: z.string(),
  /** From opening the run to deciding. */
  reviewMs: z.number(),
  /** From the run being ready for a decision to the decision. */
  waitingMs: z.number()
});

export type RunDecision = z.infer<typeof RunDecisionSchema>;

/** The task as it was when the run started; the task itself may change or disappear. */
export const RunTaskSchema = z.object({
  criteria: z.array(z.string()),
  description: z.string(),
  line: z.enum(LineKind),
  localOnly: z.boolean(),
  title: z.string()
});

export type RunTask = z.infer<typeof RunTaskSchema>;

export const CiState = { FAILED: "failed", NONE: "none", PASSED: "passed", PENDING: "pending" } as const;

export type CiState = (typeof CiState)[keyof typeof CiState];

export const RunSchema = z.object({
  baseCommit: z.string(),
  baseRef: z.string(),
  branch: z.string(),
  ci: z.enum(CiState).nullable(),
  configVersionId: z.string(),
  costUsd: z.number(),
  createdAt: z.iso.datetime(),
  /** Time spent in finished steps, without waiting. */
  durationMs: z.number(),
  failure: FailureSchema.nullable(),
  finishedAt: z.iso.datetime().nullable(),
  flow: z.enum(RunFlow),
  /** Last commit of the change. */
  headCommit: z.string(),
  id: z.string(),
  /** Module the run may change, or `null` for the whole project. */
  modulePath: z.string().nullable(),
  projectId: z.string(),
  projectName: z.string(),
  prUrl: z.string().nullable(),
  /** When a waiting run goes on by itself. */
  resumeAt: z.iso.datetime().nullable(),
  status: z.enum(RunStatus),
  task: RunTaskSchema,
  taskId: z.string(),
  updatedAt: z.iso.datetime()
});

export type Run = z.infer<typeof RunSchema>;

/** A run on a list, with who works on it now. */
export const RunSummarySchema = RunSchema.extend({
  currentStep: z
    .object({ kind: z.enum(RunStepKind), memberId: z.string().nullable(), memberName: z.string().nullable() })
    .nullable(),
  question: z.string().nullable()
});

export type RunSummary = z.infer<typeof RunSummarySchema>;

export const RunListSchema = z.array(RunSummarySchema);

export const RunDetailsSchema = z.object({
  /** Whether the last gate is green on the last commit, without which nothing is published. */
  canApprove: z.boolean(),
  decisions: z.array(RunDecisionSchema),
  notes: z.array(ReviewNoteSchema),
  questions: z.array(RunQuestionSchema),
  /** `null` when the project has no GitHub repository to publish to. */
  repository: z.string().nullable(),
  run: RunSchema,
  steps: z.array(RunStepSchema)
});

export type RunDetails = z.infer<typeof RunDetailsSchema>;

export const ChangeKind = { ADDED: "added", DELETED: "deleted", MODIFIED: "modified", RENAMED: "renamed" } as const;

export type ChangeKind = (typeof ChangeKind)[keyof typeof ChangeKind];

export const FileChangeSchema = z.object({
  additions: z.number().int(),
  change: z.enum(ChangeKind),
  deletions: z.number().int(),
  /** Unified diff of the file, or empty for a binary or an overlong one. */
  patch: z.string(),
  path: z.string()
});

export type FileChange = z.infer<typeof FileChangeSchema>;

export const FileChangeListSchema = z.array(FileChangeSchema);

export const RunStartSchema = z.strictObject({ taskId: z.string().min(1) });

export const AnswerSchema = z.strictObject({
  answer: z
    .string()
    .trim()
    .min(1, { error: () => i18next.t("validation:answer") }),
  questionId: z.string().min(1)
});

export type AnswerInput = z.infer<typeof AnswerSchema>;

export const DecisionInputSchema = z
  .strictObject({
    kind: z.enum([DecisionKind.APPROVE, DecisionKind.SEND_BACK, DecisionKind.DISCARD]),
    /** When the user first saw the finished run. */
    openedAt: z.iso.datetime(),
    reason: z.string().trim()
  })
  .refine(({ kind, reason }) => kind !== DecisionKind.SEND_BACK || reason !== "", {
    error: () => i18next.t("validation:sendBackNote"),
    path: ["reason"]
  });

export type DecisionInput = z.infer<typeof DecisionInputSchema>;

/** What a run was made with. Two runs with the same id of it are comparable. */
export const ConfigVersionSchema = z.object({
  members: z.array(
    z.object({
      /** Text of the agent or skill the member is built on. */
      basePrompt: z.string(),
      description: z.string(),
      limits: z.object({ maxCostUsd: z.number(), maxTurns: z.number(), timeoutMinutes: z.number() }),
      memberId: z.string(),
      model: z.enum(MemberModel),
      name: z.string(),
      permissions: z.array(z.string()),
      role: z.enum(MemberRole),
      version: z.number().int()
    })
  ),
  plugins: z.array(z.object({ digest: z.string(), name: z.string(), version: z.string() })),
  /** Digest of the prompts the engine writes itself. */
  prompts: z.string(),
  sdk: z.string()
});

export type ConfigVersion = z.infer<typeof ConfigVersionSchema>;
