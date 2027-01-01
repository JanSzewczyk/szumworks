import type {
  GateRun,
  MemberOverrides,
  MemberSettings,
  ModuleInput,
  Project,
  ProjectInput,
  Scope,
  TemplateInput
} from "@szumworks/shared";
import { index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const settings = sqliteTable("settings", {
  key: text().primaryKey(),
  value: text({ mode: "json" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull()
});

export const projects = sqliteTable("projects", {
  id: text().primaryKey(),
  name: text().notNull(),
  path: text().notNull().unique(),
  remoteUrl: text("remote_url"),
  mainBranch: text("main_branch").notNull(),
  prepareCommand: text("prepare_command").notNull(),
  gateCommands: text("gate_commands", { mode: "json" }).$type<ProjectInput["gateCommands"]>().notNull(),
  env: text({ mode: "json" }).$type<ProjectInput["env"]>().notNull(),
  lines: text({ mode: "json" }).$type<ProjectInput["lines"]>().notNull(),
  enabled: integer({ mode: "boolean" }).notNull(),
  status: text().$type<Project["status"]>().notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull()
});

export const modules = sqliteTable(
  "modules",
  {
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    path: text().notNull(),
    position: integer().notNull(),
    name: text().notNull(),
    technology: text().notNull(),
    profileId: text("profile_id").notNull(),
    gateCommands: text("gate_commands", { mode: "json" }).$type<ModuleInput["gateCommands"]>().notNull(),
    dependsOn: text("depends_on", { mode: "json" }).$type<ModuleInput["dependsOn"]>().notNull(),
    implementer: text()
  },
  (table) => [primaryKey({ columns: [table.projectId, table.path] })]
);

export const gateRuns = sqliteTable(
  "gate_runs",
  {
    id: text().primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    status: text().$type<GateRun["status"]>().notNull(),
    ref: text().notNull(),
    commit: text("commit_sha").notNull(),
    steps: text({ mode: "json" }).$type<GateRun["steps"]>().notNull(),
    startedAt: integer("started_at", { mode: "timestamp_ms" }).notNull(),
    finishedAt: integer("finished_at", { mode: "timestamp_ms" })
  },
  (table) => [index("gate_runs_project").on(table.projectId, table.startedAt)]
);

export const memberTemplates = sqliteTable("member_templates", {
  id: text().primaryKey(),
  settings: text({ mode: "json" }).$type<TemplateInput>().notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull()
});

export const members = sqliteTable(
  "members",
  {
    id: text().primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    templateId: text("template_id").references(() => memberTemplates.id, { onDelete: "restrict" }),
    overrides: text({ mode: "json" }).$type<MemberOverrides>().notNull(),
    /** Module paths are plain values: a project save rewrites its module rows. */
    scope: text({ mode: "json" }).$type<Scope>().notNull(),
    enabled: integer({ mode: "boolean" }).notNull(),
    isDefault: integer("is_default", { mode: "boolean" }).notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull()
  },
  (table) => [index("members_project").on(table.projectId), index("members_template").on(table.templateId)]
);

export const memberVersions = sqliteTable(
  "member_versions",
  {
    memberId: text("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    version: integer().notNull(),
    snapshot: text({ mode: "json" }).$type<{ settings: MemberSettings; scope: Scope }>().notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull()
  },
  (table) => [primaryKey({ columns: [table.memberId, table.version] })]
);
