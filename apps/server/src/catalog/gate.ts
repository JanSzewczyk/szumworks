import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import path from "node:path";
import { getLogger } from "@logtape/logtape";
import { type Result, ServiceError, ServiceErrorCode } from "@szumworks/shared/lib/service-error";
import type { GateRun, GateStep, Project } from "@szumworks/shared/schemas/project";
import { GateStatus, ProjectStatus, StepStatus } from "@szumworks/shared/types/project";
import i18next from "i18next";

import type { ProcessRegistry } from "#adapters/processes";
import { type CommandOptions, type CommandResult, commandEnv, runCommand } from "#catalog/command";
import { git, resolveBranch } from "#catalog/git";
import type { CatalogRepository } from "#catalog/repository";

const log = getLogger(["app", "catalog", "gate"]);

const STEP_TIMEOUT_MS = 15 * 60_000;

/** A gate run's folder is `<project id>__<run id>`; the worktrees of tasks beside it have another shape. */
const SEPARATOR = "__";
const UUID = "[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}";
const GATE_FOLDER = new RegExp(`^(${UUID})${SEPARATOR}${UUID}$`);

function step(command: string, cwd: string, module: string | null): GateStep {
  return { command, cwd, durationMs: null, exitCode: null, module, output: "", status: StepStatus.PENDING };
}

export function prepareSteps(project: Project): Array<GateStep> {
  return project.prepareCommand ? [step(project.prepareCommand, ".", null)] : [];
}

/** The gate of the whole repository, then of each module. */
export function gateSteps(project: Project): Array<GateStep> {
  return [
    ...project.gateCommands.map((command) => step(command, ".", null)),
    ...project.modules.flatMap((module) =>
      module.gateCommands.map((command) => step(command, module.path, module.path))
    )
  ];
}

export type StepsOptions = {
  /** Checked-out commit the commands run on. */
  folder: string;
  commit: string;
  env: Record<string, string | undefined>;
  signal: AbortSignal;
  timeoutMs?: number;
  /** When set, a failure of the first step, the preparation, skips the rest. */
  prepared: boolean;
  processes?: ProcessRegistry | undefined;
  wrapper?: ReadonlyArray<string> | undefined;
  /** Where the commands run instead of this computer, such as in a container. */
  execute?: ((command: string, options: CommandOptions) => Promise<CommandResult>) | undefined;
  onChange(): void;
};

/** Runs the steps one after another and writes each result into them. */
export async function runSteps(steps: Array<GateStep>, options: StepsOptions): Promise<void> {
  const {
    commit,
    env,
    execute = runCommand,
    folder,
    prepared,
    processes,
    signal,
    timeoutMs = STEP_TIMEOUT_MS,
    wrapper
  } = options;
  for (const [index, current] of steps.entries()) {
    const preparationFailed = prepared && steps[0]?.status === StepStatus.FAILED;
    if (signal.aborted || (index > 0 && preparationFailed)) {
      current.status = StepStatus.SKIPPED;
      continue;
    }
    current.status = StepStatus.RUNNING;
    options.onChange();

    const cwd = path.join(folder, current.cwd);
    if (!existsSync(cwd)) {
      current.status = StepStatus.FAILED;
      current.output = i18next.t("errors:noFolderInCommit", { commit: commit.slice(0, 7), folder: current.cwd });
      continue;
    }
    const result = await execute(current.command, { cwd, env, processes, signal, timeoutMs, wrapper });
    current.status = result.exitCode === 0 ? StepStatus.PASSED : StepStatus.FAILED;
    current.exitCode = result.exitCode;
    current.durationMs = result.durationMs;
    current.output = result.output;
  }
}

export type GateRunner = ReturnType<typeof createGateRunner>;

export function createGateRunner(options: {
  repository: CatalogRepository;
  worktreesDir: string;
  stepTimeoutMs?: number;
  processes?: ProcessRegistry;
}) {
  const { processes, repository, worktreesDir, stepTimeoutMs = STEP_TIMEOUT_MS } = options;
  const active = new Map<string, { controller: AbortController; finished: Promise<void> }>();
  let stopped = false;

  async function removeWorktree(projectPath: string, folder: string): Promise<void> {
    const [error] = await git(projectPath, ["worktree", "remove", "--force", folder]);
    if (!error) return;
    log.warn("Remove worktree failed", { error, folder });
    rmSync(folder, { force: true, recursive: true });
  }

  async function execute(project: Project, run: GateRun, signal: AbortSignal): Promise<void> {
    const folder = path.join(worktreesDir, `${project.id}${SEPARATOR}${run.id}`);
    try {
      mkdirSync(worktreesDir, { mode: 0o700, recursive: true });
      const [error] = await git(project.path, ["worktree", "add", "--detach", folder, run.commit]);
      if (error) {
        run.steps = [{ ...step("git worktree add", ".", null), output: error.message, status: StepStatus.FAILED }];
      } else {
        try {
          await runSteps(run.steps, {
            commit: run.commit,
            env: commandEnv(process.env, project.env),
            folder,
            onChange: () => repository.saveRun(run),
            prepared: project.prepareCommand !== "",
            processes,
            signal,
            timeoutMs: stepTimeoutMs
          });
        } finally {
          await removeWorktree(project.path, folder);
        }
      }
      const passed = run.steps.every((item) => item.status === StepStatus.PASSED);
      if (signal.aborted) run.status = GateStatus.INTERRUPTED;
      else run.status = passed ? GateStatus.PASSED : GateStatus.FAILED;
    } catch (error) {
      log.error("Gate run failed", { error, projectId: project.id, runId: run.id });
      run.status = GateStatus.FAILED;
    }
    run.finishedAt = new Date().toISOString();
    repository.saveRun(run);
    if (run.status !== GateStatus.INTERRUPTED) {
      repository.setGateStatus(
        project,
        run.status === GateStatus.PASSED ? ProjectStatus.READY : ProjectStatus.NEEDS_FIX
      );
    }
    log.info("Gate run finished", { projectId: project.id, runId: run.id, status: run.status });
  }

  return {
    /** Marks the runs a crash left behind and removes their worktrees. */
    async recover(): Promise<void> {
      for (const run of repository.runningRuns()) {
        const steps = run.steps.map((item) =>
          item.status === StepStatus.RUNNING || item.status === StepStatus.PENDING
            ? { ...item, status: StepStatus.SKIPPED }
            : item
        );
        repository.saveRun({ ...run, finishedAt: new Date().toISOString(), status: GateStatus.INTERRUPTED, steps });
      }
      if (!existsSync(worktreesDir)) return;
      for (const name of readdirSync(worktreesDir)) {
        const projectId = GATE_FOLDER.exec(name)?.[1];
        if (!projectId) continue;
        const folder = path.join(worktreesDir, name);
        const [error, project] = repository.find(projectId);
        if (error) rmSync(folder, { force: true, recursive: true });
        else await removeWorktree(project.path, folder);
      }
    },
    /** Starts a run in the background and returns it; the caller polls for its progress. */
    async start(project: Project): Promise<Result<GateRun>> {
      if (stopped) return [new ServiceError(ServiceErrorCode.UNAVAILABLE, i18next.t("errors:appClosing")), null];
      if (active.has(project.id)) {
        return [new ServiceError(ServiceErrorCode.ALREADY_EXISTS, i18next.t("errors:gateRunning")), null];
      }
      const controller = new AbortController();
      const entry = { controller, finished: Promise.resolve() };
      /** Reserved before the first await, so a second request cannot start alongside. */
      active.set(project.id, entry);

      const [error, revision] = await resolveBranch(project.path, project.mainBranch);
      if (error) {
        active.delete(project.id);
        return [error, null];
      }
      const run: GateRun = {
        id: randomUUID(),
        projectId: project.id,
        status: GateStatus.RUNNING,
        ...revision,
        finishedAt: null,
        startedAt: new Date().toISOString(),
        steps: [...prepareSteps(project), ...gateSteps(project)]
      };
      if (run.steps.length === 0) {
        active.delete(project.id);
        return [new ServiceError(ServiceErrorCode.VALIDATION, i18next.t("errors:noGateCommand")), null];
      }
      repository.saveRun(run);
      const snapshot = structuredClone(run);
      entry.finished = execute(project, run, controller.signal).finally(() => active.delete(project.id));
      return [null, snapshot];
    },

    async stop(): Promise<void> {
      stopped = true;
      const running = [...active.values()];
      for (const { controller } of running) controller.abort();
      await Promise.all(running.map(({ finished }) => finished));
    },

    /** Resolves when the project's run, if any, has ended. */
    async wait(projectId: string): Promise<void> {
      await active.get(projectId)?.finished;
    }
  };
}
