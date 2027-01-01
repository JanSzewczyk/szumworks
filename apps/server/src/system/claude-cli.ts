import { execFile } from "node:child_process";
import { promisify } from "node:util";

import { categorizeServiceError, type Result } from "@szumworks/shared/lib/service-error";

const run = promisify(execFile);

const TIMEOUT_MS = 30_000;

export type ClaudeCli = (args: Array<string>) => Promise<Result<string>>;

/**
 * The environment without what a surrounding Claude session or an API key adds: either would make `claude`
 * answer for something else than the account the user signed in to.
 */
export function claudeEnv(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  return Object.fromEntries(
    Object.entries(env).filter(([key]) => key === "CLAUDE_CONFIG_DIR" || !/^(?:ANTHROPIC_|CLAUDE)/.test(key))
  );
}

/** Asks the user's own `claude`, without a shell. Callers only read, and never send a prompt to a model. */
export function createClaudeCli({ cwd }: { cwd: string }): ClaudeCli {
  return async (args) => {
    try {
      const child = run("claude", args, { cwd, env: claudeEnv(process.env), timeout: TIMEOUT_MS });
      /** With `-p`, `claude` waits for piped input. */
      child.child.stdin?.end();
      return [null, (await child).stdout];
    } catch (error) {
      /** `claude auth status` exits with 1 when signed out and still prints the answer. */
      const stdout = (error as { stdout?: string }).stdout;
      return stdout ? [null, stdout] : [categorizeServiceError(error, "Claude CLI"), null];
    }
  };
}
