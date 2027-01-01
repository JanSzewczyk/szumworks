import { z } from "zod";

export const ProjectStatus = {
  UNCHECKED: "unchecked",
  READY: "ready",
  NEEDS_FIX: "needs-fix"
} as const;

export const FolderState = {
  OK: "ok",
  MISSING: "missing"
} as const;

export const LineKind = {
  MAINTENANCE: "maintenance",
  FEATURES: "features",
  DISCOVERY: "discovery"
} as const;

export type LineKind = (typeof LineKind)[keyof typeof LineKind];

/** Level 2 (merging on its own) arrives in stage 7. */
export const MAX_AUTONOMY_LEVEL = 1;

const LineSchema = z.object({
  enabled: z.boolean(),
  level: z.number().int().min(0).max(MAX_AUTONOMY_LEVEL)
});

export const LinesSchema = z.object({
  [LineKind.MAINTENANCE]: LineSchema,
  [LineKind.FEATURES]: LineSchema,
  [LineKind.DISCOVERY]: LineSchema
});

export const DEFAULT_LINES: z.infer<typeof LinesSchema> = {
  maintenance: { enabled: false, level: 1 },
  features: { enabled: false, level: 1 },
  discovery: { enabled: false, level: 0 }
};

const CommandSchema = z.string().trim().min(1, "Polecenie nie może być puste");

/** A folder inside the repository: relative, and never pointing above it. */
const ModulePathSchema = z
  .string()
  .trim()
  .min(1, "Podaj ścieżkę modułu")
  .refine((value) => !value.startsWith("/") && !value.split("/").includes(".."), "Ścieżka musi leżeć w repozytorium");

export const ModuleInputSchema = z.object({
  path: ModulePathSchema,
  name: z.string().trim().min(1, "Podaj nazwę modułu"),
  technology: z.string().trim(),
  profileId: z.string().min(1),
  gateCommands: z.array(CommandSchema),
  dependsOn: z.array(ModulePathSchema),
  /** Who implements tasks according to the repository's `specs/capabilities.yml`. */
  implementer: z.string().nullable()
});

export type ModuleInput = z.infer<typeof ModuleInputSchema>;

export const ProjectInputSchema = z.object({
  name: z.string().trim().min(1, "Podaj nazwę projektu"),
  path: z.string().trim().min(1, "Podaj folder"),
  mainBranch: z.string().trim().min(1, "Podaj gałąź główną"),
  prepareCommand: z.string().trim(),
  gateCommands: z.array(CommandSchema),
  env: z.record(z.string().regex(/^[A-Za-z_][A-Za-z0-9_]*$/, "Niepoprawna nazwa zmiennej"), z.string()),
  lines: LinesSchema,
  enabled: z.boolean(),
  modules: z
    .array(ModuleInputSchema)
    .min(1, "Projekt musi mieć co najmniej jeden moduł")
    .refine((modules) => new Set(modules.map((module) => module.path)).size === modules.length, {
      message: "Ścieżki modułów nie mogą się powtarzać"
    })
});

export type ProjectInput = z.infer<typeof ProjectInputSchema>;

export const ProjectSchema = ProjectInputSchema.extend({
  id: z.string(),
  remoteUrl: z.string().nullable(),
  status: z.enum(ProjectStatus),
  folderState: z.enum(FolderState)
});

export type Project = z.infer<typeof ProjectSchema>;

export const ScanRequestSchema = z.object({
  path: z.string().trim().min(1, "Podaj folder"),
  branch: z.string().trim().min(1).optional()
});

export const CloneRequestSchema = z.object({
  url: z
    .string()
    .trim()
    .regex(
      /^(https:\/\/github\.com\/|git@github\.com:)[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/?$/,
      "Podaj adres repozytorium na GitHubie"
    ),
  targetPath: z.string().trim().min(1, "Podaj folder docelowy")
});

export const ScanResultSchema = z.object({
  input: ProjectInputSchema,
  remoteUrl: z.string().nullable(),
  /** Ref and commit the proposal was read from. */
  ref: z.string(),
  commit: z.string(),
  branches: z.array(z.string())
});

export type ScanResult = z.infer<typeof ScanResultSchema>;

export const GateStatus = {
  RUNNING: "running",
  PASSED: "passed",
  FAILED: "failed",
  INTERRUPTED: "interrupted"
} as const;

export const StepStatus = {
  PENDING: "pending",
  RUNNING: "running",
  PASSED: "passed",
  FAILED: "failed",
  SKIPPED: "skipped"
} as const;

export const GateStepSchema = z.object({
  /** Module path; `null` for a step of the whole repository. */
  module: z.string().nullable(),
  cwd: z.string(),
  command: z.string(),
  status: z.enum(StepStatus),
  exitCode: z.number().int().nullable(),
  durationMs: z.number().nullable(),
  output: z.string()
});

export type GateStep = z.infer<typeof GateStepSchema>;

export const GateRunSchema = z.object({
  id: z.string(),
  projectId: z.string(),
  status: z.enum(GateStatus),
  ref: z.string(),
  commit: z.string(),
  startedAt: z.iso.datetime(),
  finishedAt: z.iso.datetime().nullable(),
  steps: z.array(GateStepSchema)
});

export type GateRun = z.infer<typeof GateRunSchema>;

export const ProjectDetailsSchema = z.object({
  project: ProjectSchema,
  latestRun: GateRunSchema.nullable()
});

export type ProjectDetails = z.infer<typeof ProjectDetailsSchema>;

export const ProjectListSchema = z.array(ProjectSchema);
