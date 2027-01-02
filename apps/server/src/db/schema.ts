import type { MergeFacts } from "@szumworks/shared/schemas/autonomy";
import type { Judgement } from "@szumworks/shared/schemas/evaluation";
import type { FlowContent, FlowPlan } from "@szumworks/shared/schemas/flow";
import type { ImprovementEvidence } from "@szumworks/shared/schemas/improvement";
import type { GateRun, GateStep, ModuleInput, Project, ProjectInput } from "@szumworks/shared/schemas/project";
import type { AgentResult, ConfigVersion, Failure, RunTask } from "@szumworks/shared/schemas/run";
import type { SlicePart } from "@szumworks/shared/schemas/task";
import type { MemberOverrides, MemberSettings, Scope, TemplateInput } from "@szumworks/shared/schemas/team";
import type { LoweredReason } from "@szumworks/shared/types/autonomy";
import type { CheckKind, CheckOutcome } from "@szumworks/shared/types/check";
import type {
  CaseSet,
  CaseState,
  EvaluationStatus,
  StopReason,
  TrialOutcome
} from "@szumworks/shared/types/evaluation";
import type { RunFlow, RunStepKind } from "@szumworks/shared/types/flow";
import type { ImprovementSize, ImprovementState } from "@szumworks/shared/types/improvement";
import type { LineKind } from "@szumworks/shared/types/project";
import type { RoutineKind } from "@szumworks/shared/types/routine";
import type {
  CiState,
  DecisionKind,
  EvidenceKind,
  FindingSeverity,
  RunEventKind,
  RunStatus,
  RunStepStatus
} from "@szumworks/shared/types/run";
import type { TaskKind, TaskPriority, TaskState } from "@szumworks/shared/types/task";
import type { BuiltinAgent, MemberModel, MemberRole } from "@szumworks/shared/types/team";
import { index, integer, primaryKey, real, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

import type { CardSnapshot } from "#board/card";
import type { CaseFeature, ChoiceRecord, VariantRecord } from "#evals/records";

export const settings = sqliteTable("settings", {
  key: text().primaryKey(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  value: text({ mode: "json" }).notNull()
});

export const projects = sqliteTable("projects", {
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  description: text().notNull().default(""),
  enabled: integer({ mode: "boolean" }).notNull(),
  env: text({ mode: "json" }).$type<ProjectInput["env"]>().notNull(),
  gateCommands: text("gate_commands", { mode: "json" }).$type<ProjectInput["gateCommands"]>().notNull(),
  id: text().primaryKey(),
  lines: text({ mode: "json" }).$type<ProjectInput["lines"]>().notNull(),
  mainBranch: text("main_branch").notNull(),
  name: text().notNull(),
  path: text().notNull().unique(),
  prepareCommand: text("prepare_command").notNull(),
  remoteUrl: text("remote_url"),
  startCommand: text("start_command").notNull().default(""),
  startUrl: text("start_url").notNull().default(""),
  status: text().$type<Project["status"]>().notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull()
});

export const modules = sqliteTable(
  "modules",
  {
    agents: text({ mode: "json" }).$type<ModuleInput["agents"]>().notNull().default({}),
    dependsOn: text("depends_on", { mode: "json" }).$type<ModuleInput["dependsOn"]>().notNull(),
    gateCommands: text("gate_commands", { mode: "json" }).$type<ModuleInput["gateCommands"]>().notNull(),
    name: text().notNull(),
    path: text().notNull(),
    position: integer().notNull(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    technology: text().notNull()
  },
  (table) => [primaryKey({ columns: [table.projectId, table.path] })]
);

export const gateRuns = sqliteTable(
  "gate_runs",
  {
    commit: text("commit_sha").notNull(),
    finishedAt: integer("finished_at", { mode: "timestamp_ms" }),
    id: text().primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    ref: text().notNull(),
    startedAt: integer("started_at", { mode: "timestamp_ms" }).notNull(),
    status: text().$type<GateRun["status"]>().notNull(),
    steps: text({ mode: "json" }).$type<GateRun["steps"]>().notNull()
  },
  (table) => [index("gate_runs_project").on(table.projectId, table.startedAt)]
);

export const memberTemplates = sqliteTable("member_templates", {
  /** Which of the agents that are always there it is; `null` for one the user made. */
  builtin: text().$type<BuiltinAgent>().unique(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  id: text().primaryKey(),
  settings: text({ mode: "json" }).$type<TemplateInput>().notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull()
});

export const members = sqliteTable(
  "members",
  {
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    enabled: integer({ mode: "boolean" }).notNull(),
    id: text().primaryKey(),
    isDefault: integer("is_default", { mode: "boolean" }).notNull(),
    overrides: text({ mode: "json" }).$type<MemberOverrides>().notNull(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    /** Module paths are plain values: a project save rewrites its module rows. */
    scope: text({ mode: "json" }).$type<Scope>().notNull(),
    templateId: text("template_id").references(() => memberTemplates.id, { onDelete: "restrict" }),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull()
  },
  (table) => [index("members_project").on(table.projectId), index("members_template").on(table.templateId)]
);

export const memberVersions = sqliteTable(
  "member_versions",
  {
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    memberId: text("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    snapshot: text({ mode: "json" }).$type<{ settings: MemberSettings; scope: Scope }>().notNull(),
    version: integer().notNull()
  },
  (table) => [primaryKey({ columns: [table.memberId, table.version] })]
);

export const tasks = sqliteTable(
  "tasks",
  {
    checkKind: text("check_kind").$type<CheckKind>(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    criteria: text({ mode: "json" }).$type<Array<string>>().notNull(),
    /** Ids of other slices. */
    dependsOn: text("depends_on", { mode: "json" }).$type<Array<string>>().notNull().default([]),
    description: text().notNull(),
    id: text().primaryKey(),
    kind: text().$type<TaskKind>().notNull().default("task"),
    line: text().$type<LineKind>().notNull(),
    localOnly: integer("local_only", { mode: "boolean" }).notNull(),
    /** Who does it. A member that is removed leaves the task to the one responsible for its module. */
    memberId: text("member_id").references(() => members.id, { onDelete: "set null" }),
    /** Plain values, not references: a project save rewrites its module rows. */
    modulePaths: text("module_paths", { mode: "json" }).$type<Array<string>>().notNull(),
    /** The feature of a slice. Removing it leaves the slices, which have their own history. */
    parentId: text("parent_id"),
    parts: text({ mode: "json" }).$type<Array<SlicePart>>().notNull().default([]),
    position: integer().notNull().default(0),
    priority: text().$type<TaskPriority>().notNull(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    state: text().$type<TaskState>().notNull(),
    title: text().notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull()
  },
  (table) => [index("tasks_project").on(table.projectId), index("tasks_parent").on(table.parentId)]
);

/** What is known about a feature besides its card. The approvals are what its slices may start from. */
export const features = sqliteTable("features", {
  planApprovedAt: integer("plan_approved_at", { mode: "timestamp_ms" }),
  /** Folder of its documents under `specs/`. */
  slug: text().notNull(),
  specApprovedAt: integer("spec_approved_at", { mode: "timestamp_ms" }),
  taskId: text("task_id").primaryKey()
});

/** Every version of a feature's documents. Plain ids: they outlive the card, like the runs. */
export const documents = sqliteTable(
  "documents",
  {
    content: text().notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    id: integer().primaryKey({ autoIncrement: true }),
    name: text().notNull(),
    runId: text("run_id").notNull(),
    stepId: text("step_id"),
    taskId: text("task_id").notNull(),
    version: integer().notNull()
  },
  (table) => [uniqueIndex("documents_version").on(table.taskId, table.name, table.version)]
);

/** One row per check of a project, created when it is first switched on or run. */
export const checks = sqliteTable(
  "checks",
  {
    enabled: integer({ mode: "boolean" }).notNull(),
    /** What the last run looked at, for checks that also run when it changes. */
    fingerprint: text(),
    intervalMinutes: integer("interval_minutes").notNull(),
    kind: text().$type<CheckKind>().notNull(),
    lastRunAt: integer("last_run_at", { mode: "timestamp_ms" }),
    message: text().notNull(),
    nextRunAt: integer("next_run_at", { mode: "timestamp_ms" }),
    outcome: text().$type<CheckOutcome>(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" })
  },
  (table) => [primaryKey({ columns: [table.projectId, table.kind] })]
);

/** Every run of a check, kept for the last weeks: `checks` holds only the latest one. */
export const checkRuns = sqliteTable(
  "check_runs",
  {
    at: integer({ mode: "timestamp_ms" }).notNull(),
    id: integer().primaryKey({ autoIncrement: true }),
    kind: text().$type<CheckKind>().notNull(),
    outcome: text().$type<CheckOutcome>().notNull(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" })
  },
  (table) => [index("check_runs_project").on(table.projectId, table.at)]
);

/** One row per routine of a project, created when it is first switched on or run. */
export const routines = sqliteTable(
  "routines",
  {
    enabled: integer({ mode: "boolean" }).notNull(),
    intervalDays: integer("interval_days").notNull(),
    kind: text().$type<RoutineKind>().notNull(),
    lastRunAt: integer("last_run_at", { mode: "timestamp_ms" }),
    memberId: text("member_id").references(() => members.id, { onDelete: "set null" }),
    message: text().notNull(),
    nextRunAt: integer("next_run_at", { mode: "timestamp_ms" }),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    runId: text("run_id")
  },
  (table) => [primaryKey({ columns: [table.projectId, table.kind] })]
);

/**
 * What a routine has already made a card of, so that it never does it twice. Kept after the task is gone: a card
 * the user removed was an answer.
 */
export const routineCards = sqliteTable(
  "routine_cards",
  {
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    id: integer().primaryKey({ autoIncrement: true }),
    /** What the card is about: a file, an issue, a check. */
    key: text().notNull(),
    kind: text().$type<RoutineKind>().notNull(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    runId: text("run_id").notNull(),
    /** `null` for a report that was read and led to no card. */
    taskId: text("task_id"),
    title: text().notNull()
  },
  (table) => [
    uniqueIndex("routine_cards_key").on(table.projectId, table.kind, table.key, table.taskId),
    index("routine_cards_run").on(table.runId)
  ]
);

/**
 * A task's card on the GitHub board. No foreign key: a card outlives its task until the next
 * synchronization has removed it from the board.
 */
export const cards = sqliteTable(
  "cards",
  {
    /** Whether the issue was closed when last looked at, so closing counts once. */
    closed: integer({ mode: "boolean" }).notNull(),
    /** The draft's or the issue's id, which is what its text is changed by. */
    contentId: text("content_id").notNull(),
    issueUrl: text("issue_url"),
    itemId: text("item_id").primaryKey(),
    /** What the card and the task last agreed on, the base of the next comparison. */
    snapshot: text({ mode: "json" }).$type<CardSnapshot>().notNull(),
    taskId: text("task_id").notNull()
  },
  (table) => [uniqueIndex("cards_task").on(table.taskId)]
);

export const taskHistory = sqliteTable(
  "task_history",
  {
    at: integer({ mode: "timestamp_ms" }).notNull(),
    id: integer().primaryKey({ autoIncrement: true }),
    taskId: text("task_id")
      .notNull()
      .references(() => tasks.id, { onDelete: "cascade" }),
    text: text().notNull()
  },
  (table) => [index("task_history_task").on(table.taskId)]
);

/** Process groups the server started and that have not ended yet, to be stopped after a crash. */
export const processGroups = sqliteTable("process_groups", {
  id: integer().primaryKey({ autoIncrement: true }),
  label: text().notNull(),
  pid: integer().notNull(),
  startedAt: integer("started_at", { mode: "timestamp_ms" }).notNull()
});

/** What runs were made with, once per distinct content; the id is a digest of it. */
export const configVersions = sqliteTable("config_versions", {
  content: text({ mode: "json" }).$type<ConfigVersion>().notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  id: text().primaryKey()
});

/**
 * The history of work, which outlives what it was about: tasks, members and projects are plain ids with the
 * values of the time beside them, so removing one of them never removes a run.
 */
export const runs = sqliteTable(
  "runs",
  {
    baseCommit: text("base_commit").notNull(),
    baseRef: text("base_ref").notNull(),
    branch: text().notNull(),
    ci: text().$type<CiState>(),
    /** The latest one; each step keeps the one it ran with. */
    configVersionId: text("config_version_id")
      .notNull()
      .references(() => configVersions.id),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    failure: text({ mode: "json" }).$type<Failure>(),
    finishedAt: integer("finished_at", { mode: "timestamp_ms" }),
    flow: text().$type<RunFlow>().notNull(),
    /** The flow it started with. An edit made later is for the runs after it. */
    flowPlan: text("flow_plan", { mode: "json" }).$type<FlowPlan>(),
    headCommit: text("head_commit").notNull(),
    id: text().primaryKey(),
    isContained: integer("is_contained", { mode: "boolean" }).notNull().default(false),
    isToolPatch: integer("is_tool_patch", { mode: "boolean" }),
    modulePath: text("module_path"),
    modulePaths: text("module_paths", { mode: "json" }).$type<Array<string>>().notNull().default([]),
    projectId: text("project_id").notNull(),
    projectName: text("project_name").notNull(),
    prUrl: text("pr_url"),
    /** The single commit that was pushed, so publishing again pushes the same one. */
    publishedCommit: text("published_commit"),
    resumeAt: integer("resume_at", { mode: "timestamp_ms" }),
    status: text().$type<RunStatus>().notNull(),
    task: text({ mode: "json" }).$type<RunTask>().notNull(),
    taskId: text("task_id").notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull()
  },
  (table) => [index("runs_task").on(table.taskId), index("runs_project").on(table.projectId, table.createdAt)]
);

/** One row per attempt of a step, so a restart never overwrites what happened before. */
export const runSteps = sqliteTable(
  "run_steps",
  {
    attempt: integer().notNull(),
    cacheReadTokens: integer("cache_read_tokens").notNull().default(0),
    cacheWriteTokens: integer("cache_write_tokens").notNull().default(0),
    changedFiles: text("changed_files", { mode: "json" }).$type<Array<string>>().notNull(),
    configVersionId: text("config_version_id").references(() => configVersions.id),
    costUsd: real("cost_usd").notNull().default(0),
    durationMs: integer("duration_ms"),
    /** Commit of the worktree after the step, or `null` until it has finished. */
    endCommit: text("end_commit"),
    failure: text({ mode: "json" }).$type<Failure>(),
    finishedAt: integer("finished_at", { mode: "timestamp_ms" }),
    gate: text({ mode: "json" }).$type<Array<GateStep>>(),
    id: text().primaryKey(),
    inputTokens: integer("input_tokens").notNull().default(0),
    kind: text().$type<RunStepKind>().notNull(),
    memberId: text("member_id"),
    memberName: text("member_name"),
    memberVersion: integer("member_version"),
    model: text(),
    modulePath: text("module_path"),
    outputTokens: integer("output_tokens").notNull().default(0),
    part: text(),
    /** Order of the steps in the run, from 1. */
    position: integer().notNull(),
    result: text({ mode: "json" }).$type<AgentResult>(),
    revertedFiles: text("reverted_files", { mode: "json" }).$type<Array<string>>().notNull(),
    role: text().$type<MemberRole>(),
    round: integer().notNull(),
    runId: text("run_id")
      .notNull()
      .references(() => runs.id, { onDelete: "cascade" }),
    /** Claude session, kept to go on with it after an answer or a renewed limit. */
    sessionId: text("session_id"),
    /** Commit the step started from and restarts from. */
    startCommit: text("start_commit").notNull(),
    startedAt: integer("started_at", { mode: "timestamp_ms" }).notNull(),
    status: text().$type<RunStepStatus>().notNull(),
    transcriptPath: text("transcript_path"),
    turns: integer().notNull().default(0)
  },
  (table) => [
    uniqueIndex("run_steps_run").on(table.runId, table.position),
    index("run_steps_member").on(table.memberId)
  ]
);

/**
 * What was spent and when. A step that waits over midnight costs on both days, which its own total cannot say.
 * Kept without references: money spent stays spent.
 */
export const runCosts = sqliteTable(
  "run_costs",
  {
    at: integer({ mode: "timestamp_ms" }).notNull(),
    costUsd: real("cost_usd").notNull(),
    id: integer().primaryKey({ autoIncrement: true }),
    runId: text("run_id").notNull(),
    stepId: text("step_id").notNull()
  },
  (table) => [index("run_costs_at").on(table.at)]
);

export const runEvents = sqliteTable(
  "run_events",
  {
    at: integer({ mode: "timestamp_ms" }).notNull(),
    command: text(),
    durationMs: integer("duration_ms"),
    exitCode: integer("exit_code"),
    id: integer().primaryKey({ autoIncrement: true }),
    kind: text().$type<RunEventKind>().notNull(),
    runId: text("run_id")
      .notNull()
      .references(() => runs.id, { onDelete: "cascade" }),
    stepId: text("step_id")
      .notNull()
      .references(() => runSteps.id, { onDelete: "cascade" }),
    text: text().notNull(),
    tool: text()
  },
  (table) => [index("run_events_run").on(table.runId, table.id)]
);

export const reviewNotes = sqliteTable(
  "review_notes",
  {
    file: text(),
    id: integer().primaryKey({ autoIncrement: true }),
    line: integer(),
    runId: text("run_id")
      .notNull()
      .references(() => runs.id, { onDelete: "cascade" }),
    severity: text().$type<FindingSeverity>().notNull(),
    stepId: text("step_id")
      .notNull()
      .references(() => runSteps.id, { onDelete: "cascade" }),
    text: text().notNull()
  },
  (table) => [index("review_notes_run").on(table.runId)]
);

/** What was offered as proof of a criterion, with what the server found. Refused proofs are kept too. */
export const runEvidence = sqliteTable(
  "run_evidence",
  {
    at: integer({ mode: "timestamp_ms" }).notNull(),
    /** The change it is about. A later commit makes it out of date. */
    commit: text("commit_sha").notNull(),
    criterion: integer().notNull(),
    id: integer().primaryKey({ autoIncrement: true }),
    isVerified: integer("is_verified", { mode: "boolean" }).notNull(),
    kind: text().$type<EvidenceKind>().notNull(),
    name: text().notNull(),
    ref: text().notNull(),
    runId: text("run_id")
      .notNull()
      .references(() => runs.id, { onDelete: "cascade" }),
    stepId: text("step_id")
      .notNull()
      .references(() => runSteps.id, { onDelete: "cascade" }),
    text: text().notNull()
  },
  (table) => [index("run_evidence_run").on(table.runId)]
);

export const runQuestions = sqliteTable(
  "run_questions",
  {
    answer: text(),
    answeredAt: integer("answered_at", { mode: "timestamp_ms" }),
    askedAt: integer("asked_at", { mode: "timestamp_ms" }).notNull(),
    id: text().primaryKey(),
    question: text().notNull(),
    runId: text("run_id")
      .notNull()
      .references(() => runs.id, { onDelete: "cascade" }),
    stepId: text("step_id")
      .notNull()
      .references(() => runSteps.id, { onDelete: "cascade" })
  },
  (table) => [index("run_questions_run").on(table.runId)]
);

export const runDecisions = sqliteTable(
  "run_decisions",
  {
    at: integer({ mode: "timestamp_ms" }).notNull(),
    id: integer().primaryKey({ autoIncrement: true }),
    isAutomatic: integer("is_automatic", { mode: "boolean" }).notNull().default(false),
    kind: text().$type<DecisionKind>().notNull(),
    reason: text().notNull(),
    reviewMs: integer("review_ms").notNull(),
    runId: text("run_id")
      .notNull()
      .references(() => runs.id, { onDelete: "cascade" }),
    stepId: text("step_id"),
    waitingMs: integer("waiting_ms").notNull()
  },
  (table) => [index("run_decisions_run").on(table.runId)]
);

/**
 * What became of a change after its merge. Most of it is found in git and on GitHub; the user adds what only they
 * can know.
 */
export const runOutcomes = sqliteTable("run_outcomes", {
  bugAt: integer("bug_at", { mode: "timestamp_ms" }),
  bugNote: text("bug_note").notNull().default(""),
  checkedAt: integer("checked_at", { mode: "timestamp_ms" }),
  /** Of the main branch on the merge commit. */
  ci: text().$type<CiState>(),
  /** Whether someone added commits of their own to the pull request. `null` until GitHub was asked. */
  isEdited: integer("is_edited", { mode: "boolean" }),
  mergeCommit: text("merge_commit"),
  /** `null` beside a date: the user marked it by hand. */
  revertCommit: text("revert_commit"),
  revertedAt: integer("reverted_at", { mode: "timestamp_ms" }),
  runId: text("run_id")
    .primaryKey()
    .references(() => runs.id, { onDelete: "cascade" })
});

/** Every version of a flow the user has saved. Without one the built-in flow holds. */
export const flowVersions = sqliteTable(
  "flow_versions",
  {
    content: text({ mode: "json" }).$type<FlowContent>().notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    flow: text().$type<RunFlow>().notNull(),
    /** From 1. The built-in flow is 0 and is not saved. */
    version: integer().notNull()
  },
  (table) => [primaryKey({ columns: [table.flow, table.version] })]
);

/** Level 2 of a project, for the one class of change that can have it. Without a row it is off. */
export const autonomy = sqliteTable("autonomy", {
  /** Approvals before this moment count no more. */
  countFrom: integer("count_from", { mode: "timestamp_ms" }),
  isEnabled: integer("is_enabled", { mode: "boolean" }).notNull().default(false),
  loweredAt: integer("lowered_at", { mode: "timestamp_ms" }),
  loweredReason: text("lowered_reason").$type<LoweredReason>(),
  loweredRunId: text("lowered_run_id"),
  projectId: text("project_id")
    .primaryKey()
    .references(() => projects.id, { onDelete: "cascade" }),
  required: integer().notNull()
});

/** Written before GitHub is asked to merge, so that no automatic merge is without the facts it was decided on. */
export const automaticMerges = sqliteTable(
  "automatic_merges",
  {
    askedAt: integer("asked_at", { mode: "timestamp_ms" }).notNull(),
    facts: text({ mode: "json" }).$type<MergeFacts>().notNull(),
    /** When the level was lowered because of it, so that one merge does it once. */
    loweredAt: integer("lowered_at", { mode: "timestamp_ms" }),
    mergedAt: integer("merged_at", { mode: "timestamp_ms" }),
    projectId: text("project_id").notNull(),
    runId: text("run_id")
      .primaryKey()
      .references(() => runs.id, { onDelete: "cascade" })
  },
  (table) => [index("automatic_merges_project").on(table.projectId, table.mergedAt)]
);

/** What the search for improvements has proposed and what the user said to it. Kept after the card is gone. */
type SeenEvidence = ImprovementEvidence & { level: number; runId: string; since: string | null };

export const improvements = sqliteTable(
  "improvements",
  {
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    decidedAt: integer("decided_at", { mode: "timestamp_ms" }),
    evidence: text({ mode: "json" }).$type<Array<ImprovementEvidence>>().notNull(),
    id: text().primaryKey(),
    /** Evidence the server knew of when the user said no, and how much of it. Only what came later counts as new. */
    knownAtDecision: text("known_at_decision", { mode: "json" }).$type<Record<string, number>>(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    runId: text("run_id").notNull(),
    size: text().$type<ImprovementSize>().notNull(),
    state: text().$type<ImprovementState>().notNull(),
    taskId: text("task_id").notNull(),
    title: text().notNull()
  },
  (table) => [
    index("improvements_project").on(table.projectId, table.state),
    index("improvements_task").on(table.taskId)
  ]
);

/** Everything the searches in a project were given, each with the last run that saw it. */
export const discovery = sqliteTable("discovery", {
  notesFolder: text("notes_folder").notNull().default(""),
  projectId: text("project_id")
    .primaryKey()
    .references(() => projects.id, { onDelete: "cascade" }),
  seen: text({ mode: "json" }).$type<Array<SeenEvidence>>().notNull().default([])
});

/** A finished run kept as a question with a known answer. Its commits are kept apart from the project's repository. */
export const evalCases = sqliteTable(
  "eval_cases",
  {
    baseCommit: text("base_commit").notNull(),
    /** Criteria the hidden tests prove, as places in the task's list, from 1. */
    covered: text({ mode: "json" }).$type<Array<number>>().notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    /** What a slice was built on besides the repository, as it was when the case was saved. */
    feature: text({ mode: "json" }).$type<CaseFeature>(),
    flow: text().$type<RunFlow>().notNull(),
    id: text().primaryKey(),
    isSolved: integer("is_solved", { mode: "boolean" }).notNull(),
    modulePaths: text("module_paths", { mode: "json" }).$type<Array<string>>().notNull(),
    /** The commands and modules that fit the commit the case begins with. */
    project: text({ mode: "json" }).$type<Project>().notNull(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    runCostUsd: real("run_cost_usd").notNull(),
    runId: text("run_id").notNull(),
    set: text("case_set").$type<CaseSet>().notNull(),
    solutionCommit: text("solution_commit").notNull(),
    state: text().$type<CaseState>().notNull(),
    stateDetail: text("state_detail").notNull().default(""),
    task: text({ mode: "json" }).$type<RunTask>().notNull(),
    /** Test files of the change that no session of a trial may see. */
    tests: text({ mode: "json" }).$type<Array<string>>().notNull()
  },
  (table) => [uniqueIndex("eval_cases_run").on(table.runId), index("eval_cases_project").on(table.projectId)]
);

/** One comparison of variants on a set of cases, with everything it is made with as it was at the start. */
export const evaluations = sqliteTable(
  "evaluations",
  {
    budgetUsd: real("budget_usd").notNull(),
    choice: text({ mode: "json" }).$type<ChoiceRecord>(),
    /** Of the whole team, to tell later whether it has changed. */
    configVersionId: text("config_version_id")
      .notNull()
      .references(() => configVersions.id),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    finishedAt: integer("finished_at", { mode: "timestamp_ms" }),
    id: text().primaryKey(),
    judgeModel: text("judge_model").$type<MemberModel>().notNull(),
    projectId: text("project_id").notNull(),
    projectName: text("project_name").notNull(),
    set: text("case_set").$type<CaseSet>().notNull(),
    /** Of the agents, skills and plugins the team is built on, which are files that anyone can change meanwhile. */
    sourcesDigest: text("sources_digest").notNull(),
    status: text().$type<EvaluationStatus>().notNull(),
    stopDetail: text("stop_detail").notNull().default(""),
    stopReason: text("stop_reason").$type<StopReason>(),
    trials: integer().notNull(),
    variants: text({ mode: "json" }).$type<Array<VariantRecord>>().notNull()
  },
  (table) => [index("evaluations_project").on(table.projectId, table.createdAt)]
);

/** One try at a case by one variant. Its run is in the storage of the evaluations, not among the runs here. */
export const evalTrials = sqliteTable(
  "eval_trials",
  {
    /** The case may be removed later; the title beside it stays. */
    caseId: text("case_id").notNull(),
    costUsd: real("cost_usd").notNull().default(0),
    durationMs: integer("duration_ms").notNull().default(0),
    evaluationId: text("evaluation_id")
      .notNull()
      .references(() => evaluations.id, { onDelete: "cascade" }),
    gate: integer({ mode: "boolean" }),
    id: text().primaryKey(),
    /** Not part of the cost: a variant must not look dearer because its work was harder to judge. */
    judgeCostUsd: real("judge_cost_usd").notNull().default(0),
    judgement: text({ mode: "json" }).$type<Judgement>(),
    /** Which of the tries of the same variant at the same case, from 1. */
    number: integer().notNull(),
    outcome: text().$type<TrialOutcome>(),
    /** Order in which the trials are done, from 1. */
    position: integer().notNull(),
    reason: text({ mode: "json" }).$type<Failure>(),
    rounds: integer().notNull().default(0),
    runId: text("run_id"),
    startedAt: integer("started_at", { mode: "timestamp_ms" }),
    tests: text({ mode: "json" }).$type<Array<GateStep>>(),
    title: text().notNull(),
    userVerdict: integer("user_verdict", { mode: "boolean" }),
    /** Place in the evaluation's list of variants. */
    variant: integer().notNull()
  },
  (table) => [uniqueIndex("eval_trials_place").on(table.evaluationId, table.position)]
);
