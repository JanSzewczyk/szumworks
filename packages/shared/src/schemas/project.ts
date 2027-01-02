import { MAX_AUTONOMY_LEVEL } from "@szumworks/shared/constants/project";
import { MODULE_ROLES } from "@szumworks/shared/constants/team";
import {
  FolderState,
  GateStatus,
  LineKind,
  ProjectStatus,
  ScanField,
  StepStatus
} from "@szumworks/shared/types/project";
import i18next from "i18next";
import { z } from "zod";

const LineSchema = z.object({
  enabled: z.boolean(),
  level: z.number().int().min(0).max(MAX_AUTONOMY_LEVEL)
});

export const LinesSchema = z.object({
  [LineKind.MAINTENANCE]: LineSchema,
  [LineKind.FEATURES]: LineSchema,
  [LineKind.DISCOVERY]: LineSchema
});

const CommandSchema = z
  .string()
  .trim()
  .min(1, { error: () => i18next.t("validation:emptyCommand") });

/** A folder inside the repository: relative, and never pointing above it. */
const ModulePathSchema = z
  .string()
  .trim()
  .min(1, { error: () => i18next.t("validation:modulePath") })
  .refine((value) => !value.startsWith("/") && !value.split("/").includes(".."), {
    error: () => i18next.t("validation:pathInRepository")
  });

const ModuleAgentsSchema = z.partialRecord(z.enum(MODULE_ROLES), z.string().trim().min(1));

export type ModuleAgents = z.infer<typeof ModuleAgentsSchema>;

export const ModuleInputSchema = z.object({
  /** Agents the scan chose for the module, by role; a proposed team is built on them. */
  agents: ModuleAgentsSchema,
  dependsOn: z.array(ModulePathSchema),
  gateCommands: z.array(CommandSchema),
  /** Who implements tasks according to the repository's `specs/capabilities.yml`. */
  implementer: z.string().nullable(),
  name: z
    .string()
    .trim()
    .min(1, { error: () => i18next.t("validation:moduleName") }),
  path: ModulePathSchema,
  profileId: z.string().min(1),
  technology: z.string().trim()
});

export type ModuleInput = z.infer<typeof ModuleInputSchema>;

export const ProjectInputSchema = z.object({
  /** The user's own words about the project; empty when there are none. */
  description: z.string().trim(),
  enabled: z.boolean(),
  env: z.record(
    z.string().regex(/^[A-Za-z_][A-Za-z0-9_]*$/, { error: () => i18next.t("validation:envName") }),
    z.string()
  ),
  gateCommands: z.array(CommandSchema),
  lines: LinesSchema,
  mainBranch: z
    .string()
    .trim()
    .min(1, { error: () => i18next.t("validation:mainBranch") }),
  modules: z
    .array(ModuleInputSchema)
    .min(1, { error: () => i18next.t("validation:modulesRequired") })
    .refine((modules) => new Set(modules.map((module) => module.path)).size === modules.length, {
      error: () => i18next.t("validation:uniqueModulePaths")
    }),
  name: z
    .string()
    .trim()
    .min(1, { error: () => i18next.t("validation:projectName") }),
  path: z
    .string()
    .trim()
    .min(1, { error: () => i18next.t("validation:folder") }),
  prepareCommand: z.string().trim(),
  /** Starts the app for the QA member. Empty when there is nothing to start. */
  startCommand: z.string().trim(),
  /** Where the started app answers. `{port}` stands for the free port the server picked. */
  startUrl: z
    .string()
    .trim()
    .regex(/^(http:\/\/(localhost|127\.0\.0\.1)(:(\d{2,5}|\{port\}))?(\/\S*)?)?$/, {
      error: () => i18next.t("validation:startUrl")
    })
});

export type ProjectInput = z.infer<typeof ProjectInputSchema>;

export const ProjectSchema = ProjectInputSchema.extend({
  folderState: z.enum(FolderState),
  id: z.string(),
  /** The folder as shown, from the home folder: `~/Projects/store`. */
  pathLabel: z.string(),
  remoteUrl: z.string().nullable(),
  status: z.enum(ProjectStatus)
});

export type Project = z.infer<typeof ProjectSchema>;

export const ScanRequestSchema = z.object({
  branch: z.string().trim().min(1).optional(),
  path: z
    .string()
    .trim()
    .min(1, { error: () => i18next.t("validation:folder") }),
  /** The project that is scanned again: the scan keeps what is still right in it. */
  projectId: z.string().min(1).optional()
});

export const CloneRequestSchema = z.object({
  targetPath: z
    .string()
    .trim()
    .min(1, { error: () => i18next.t("validation:targetFolder") }),
  url: z
    .string()
    .trim()
    .regex(/^(https:\/\/github\.com\/|git@github\.com:)[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/?$/, {
      error: () => i18next.t("validation:githubUrl")
    })
});

/** Where in the scanned commit a proposed value comes from. */
export const ScanSourceSchema = z.object({
  field: z.enum(ScanField),
  file: z.string(),
  line: z.number().int().positive(),
  /** Module path; `null` for a value of the whole repository. */
  module: z.string().nullable(),
  /** The command of the scanned project that this one stands in for. */
  replaces: z.string().nullable(),
  value: z.string()
});

export type ScanSource = z.infer<typeof ScanSourceSchema>;

export const ScanResultSchema = z.object({
  branches: z.array(z.string()),
  commit: z.string(),
  /** Where the files of the repository disagree, in the user's language. */
  conflicts: z.array(z.string()),
  input: ProjectInputSchema,
  /** Why there is no proposal; `input` then holds only what git knows and one empty module. */
  problem: z.string().nullable(),
  /** Ref and commit the proposal was read from. */
  ref: z.string(),
  remoteUrl: z.string().nullable(),
  sources: z.array(ScanSourceSchema)
});

export type ScanResult = z.infer<typeof ScanResultSchema>;

export const GateStepSchema = z.object({
  command: z.string(),
  cwd: z.string(),
  durationMs: z.number().nullable(),
  exitCode: z.number().int().nullable(),
  /** Module path; `null` for a step of the whole repository. */
  module: z.string().nullable(),
  output: z.string(),
  /** Absent before the step starts, and in steps stored before this was kept. */
  startedAt: z.iso.datetime().optional(),
  status: z.enum(StepStatus)
});

export type GateStep = z.infer<typeof GateStepSchema>;

export const GateRunSchema = z.object({
  commit: z.string(),
  finishedAt: z.iso.datetime().nullable(),
  id: z.string(),
  projectId: z.string(),
  ref: z.string(),
  startedAt: z.iso.datetime(),
  status: z.enum(GateStatus),
  steps: z.array(GateStepSchema)
});

export type GateRun = z.infer<typeof GateRunSchema>;

/** A run in the history: without its steps and their output, only the command that failed first. */
export const GateRunSummarySchema = GateRunSchema.omit({ steps: true }).extend({
  failedCommand: z.string().nullable()
});

export type GateRunSummary = z.infer<typeof GateRunSummarySchema>;

export const GateRunListSchema = z.array(GateRunSummarySchema);

export const ProjectDetailsSchema = z.object({
  latestRun: GateRunSchema.nullable(),
  project: ProjectSchema
});

export type ProjectDetails = z.infer<typeof ProjectDetailsSchema>;

export const ProjectListSchema = z.array(ProjectSchema);
