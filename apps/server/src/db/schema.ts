import type { CheckOutcome } from "@szumworks/shared/check";
import type { CheckKind } from "@szumworks/shared/check-kind";
import type { GateRun, LineKind, ModuleInput, Project, ProjectInput } from "@szumworks/shared/project";
import type { TaskPriority, TaskState } from "@szumworks/shared/task";
import type { MemberOverrides, MemberSettings, Scope, TemplateInput } from "@szumworks/shared/team";
import { index, integer, primaryKey, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

import type { CardSnapshot } from "#board/card";

export const settings = sqliteTable("settings", {
  key: text().primaryKey(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  value: text({ mode: "json" }).notNull()
});

export const projects = sqliteTable("projects", {
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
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
  status: text().$type<Project["status"]>().notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull()
});

export const modules = sqliteTable(
  "modules",
  {
    dependsOn: text("depends_on", { mode: "json" }).$type<ModuleInput["dependsOn"]>().notNull(),
    gateCommands: text("gate_commands", { mode: "json" }).$type<ModuleInput["gateCommands"]>().notNull(),
    implementer: text(),
    name: text().notNull(),
    path: text().notNull(),
    position: integer().notNull(),
    profileId: text("profile_id").notNull(),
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
    description: text().notNull(),
    id: text().primaryKey(),
    line: text().$type<LineKind>().notNull(),
    localOnly: integer("local_only", { mode: "boolean" }).notNull(),
    /** Plain values, not references: a project save rewrites its module rows. */
    modulePaths: text("module_paths", { mode: "json" }).$type<Array<string>>().notNull(),
    priority: text().$type<TaskPriority>().notNull(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    state: text().$type<TaskState>().notNull(),
    title: text().notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull()
  },
  (table) => [index("tasks_project").on(table.projectId)]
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
