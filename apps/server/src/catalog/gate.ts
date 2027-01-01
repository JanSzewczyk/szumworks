import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import path from "node:path";
import { getLogger } from "@logtape/logtape";
import {
  type GateRun,
  GateStatus,
  type GateStep,
  type Project,
  ProjectStatus,
  StepStatus
} from "@szumworks/shared/project";
import { type Result, ServiceError, ServiceErrorCode } from "@szumworks/shared/service-error";
import i18next from "i18next";

import { commandEnv, runCommand } from "#catalog/command";
import { git, resolveBranch } from "#catalog/git";
import type { CatalogRepository } from "#catalog/repository";

const log = getLogger(["app", "catalog", "gate"]);

const STEP_TIMEOUT_MS = 15 * 60_000;

/** Separates the project id from the run id in a worktree's folder name. */
const SEPARATOR = "__";

function step(command: string, cwd: string, module: string | null): GateStep {
  return { command, cwd, durationMs: null, exitCode: null, module, output: "", status: StepStatus.PENDING };
}

/** Preparation first, then the gate of the whole repository, then of each module. */
function planSteps(project: Project): Array<GateStep> {
  return [
    ...(project.prepareCommand ? [step(project.prepareCommand, ".", null)] : []),
    ...project.gateCommands.map((command) => step(command, ".", null)),
    ...project.modules.flatMap((module) =>
      module.gateCommands.map((command) => step(command, module.path, module.path))
    )
  ];
}

export type GateRunner = ReturnType<typeof createGateRunner>;

export function createGateRunner(options: {
  repository: CatalogRepository;
  worktreesDir: string;
  stepTimeoutMs?: number;
}) {
  const { repository, worktreesDir, stepTimeoutMs = STEP_TIMEOUT_MS } = options;
  const active = new Map<string, { controller: AbortController; finished: Promise<void> }>();
  let stopped = false;

  async function removeWorktree(projectPath: string, folder: string): Promise<void> {
    const [error] = await git(projectPath, ["worktree", "remove", "--force", folder]);
    if (!error) return;
    log.warn("Remove worktree failed", { error, folder });
    rmSync(folder, { force: true, recursive: true });
  }

  async function runSteps(project: Project, run: GateRun, folder: string, signal: AbortSignal): Promise<void> {
    const env = commandEnv(process.env, project.env);
    for (const [index, current] of run.steps.entries()) {
      const preparationFailed = project.prepareCommand !== "" && run.steps[0]?.status === StepStatus.FAILED;
      if (signal.aborted || (index > 0 && preparationFailed)) {
        current.status = StepStatus.SKIPPED;
        continue;
      }
      current.status = StepStatus.RUNNING;
      repository.saveRun(run);

      const cwd = path.join(folder, current.cwd);
      if (!existsSync(cwd)) {
        current.status = StepStatus.FAILED;
        current.output = i18next.t("errors:noFolderInCommit", { commit: run.commit.slice(0, 7), folder: current.cwd });
        continue;
      }
      const result = await runCommand(current.command, { cwd, env, signal, timeoutMs: stepTimeoutMs });
      current.status = result.exitCode === 0 ? StepStatus.PASSED : StepStatus.FAILED;
      current.exitCode = result.exitCode;
      current.durationMs = result.durationMs;
      current.output = result.output;
    }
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
          await runSteps(project, run, folder, signal);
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
        const folder = path.join(worktreesDir, name);
        const [error, project] = repository.find(name.split(SEPARATOR)[0] ?? "");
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
        steps: planSteps(project)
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
