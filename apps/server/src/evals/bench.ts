import { rmSync } from "node:fs";
import path from "node:path";
import type { Result } from "@szumworks/shared/lib/service-error";
import type { GateStep, Project } from "@szumworks/shared/schemas/project";
import { StepStatus } from "@szumworks/shared/types/project";
import { gateSteps, prepareSteps } from "@szumworks/shared/utils/gate-steps";
import { redactSecrets } from "@szumworks/shared/utils/task-prompt";
import { sandboxWrapper } from "#adapters/command-sandbox";
import type { ProcessRegistry } from "#adapters/processes";
import { runSteps } from "#catalog/gate";
import { emptyConfigDir, gateEnv } from "#engine/environment";
import { createWorktree, removeWorktree, resetWorktree, type Worktree } from "#engine/worktree";

/** Folders of the checks, beside the ones of the runs. */
const PREFIX = "check-";

export type Bench = ReturnType<typeof createBench>;

export function isGreen(steps: ReadonlyArray<GateStep>): boolean {
  return steps.length > 0 && steps.every((step) => step.status === StepStatus.PASSED);
}

/** Runs the project's commands on a commit in a checkout of its own, in the same sandbox as the gate of a run. */
export function createBench({
  dataDir,
  hidden,
  port,
  processes,
  worktreesDir
}: {
  dataDir: string;
  hidden(): ReadonlyArray<string>;
  port: number;
  processes?: ProcessRegistry | undefined;
  worktreesDir: string;
}) {
  return {
    /** Everything the project checks itself with, from a checkout without anything git does not know. */
    async check(tree: Worktree, commit: string, project: Project, signal: AbortSignal): Promise<Array<GateStep>> {
      const preparation = prepareSteps(project);
      const steps = [...preparation, ...gateSteps(project)];
      await runSteps(steps, {
        commit,
        env: gateEnv(process.env, project.env, emptyConfigDir(dataDir)),
        folder: tree.folder,
        onChange: () => undefined,
        prepared: preparation.length > 0,
        processes,
        signal,
        wrapper: sandboxWrapper({ dataDir, hidden: hidden(), project: tree.project, worktree: tree.folder }, { port })
      });
      return steps.map((step) => ({ ...step, output: redactSecrets(step.output, project.env) }));
    },

    isOwn: (name: string): boolean => name.startsWith(PREFIX),

    reset: (tree: Worktree, commit: string): Promise<Result<true>> => resetWorktree(tree, commit, { all: true }),

    /** The checkout is gone afterwards, however the work ends. */
    async withCheckout<T>(
      { commit, name, repo }: { commit: string; name: string; repo: string },
      work: (tree: Worktree) => Promise<Result<T>>
    ): Promise<Result<T>> {
      const folder = path.join(worktreesDir, `${PREFIX}${name}`);
      const branch = `check/${name}`;
      const [error, tree] = await createWorktree(repo, folder, { branch, commit });
      if (error) return [error, null];
      try {
        return await work(tree);
      } finally {
        await removeWorktree(repo, folder, branch);
        rmSync(folder, { force: true, recursive: true });
      }
    }
  };
}
