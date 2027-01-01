import { spawn } from "node:child_process";
import i18next from "i18next";
import { killGroup, type ProcessRegistry } from "#adapters/processes";

const MAX_OUTPUT = 20_000;

/** How long a command may keep its output open after it has exited. */
const DRAIN_MS = 2000;

/** Variables of the Szumworks process that must not change how a project's commands behave. */
const OWN_VARIABLES = /^(npm_|SZUMWORKS_)|^(NODE_ENV|LOG_LEVEL|INIT_CWD|VIRTUAL_ENV|SKIP_ENV_VALIDATION|COLOR)$/i;

/**
 * The environment of a project's command: without what Szumworks and `npm start` added, including
 * their `node_modules/.bin` on the PATH, and with `CI` set so nothing waits in watch mode.
 */
export function commandEnv(
  base: NodeJS.ProcessEnv,
  project: Record<string, string>
): Record<string, string | undefined> {
  const env = Object.fromEntries(Object.entries(base).filter(([name]) => !OWN_VARIABLES.test(name)));
  const pathEntries = (env.PATH ?? "").split(":").filter((entry) => !/node_modules|node-gyp-bin/.test(entry));
  return { ...env, CI: "true", PATH: pathEntries.join(":"), ...project };
}

export type CommandResult = { exitCode: number | null; output: string; durationMs: number };

export type CommandOptions = {
  cwd: string;
  env: Record<string, string | undefined>;
  timeoutMs: number;
  /** Aborting kills the command and everything it started. */
  signal: AbortSignal;
  /** Where the command's process group is remembered, so it does not outlive a killed server. */
  processes?: ProcessRegistry | undefined;
  /** Program the shell runs under, such as a sandbox. */
  wrapper?: ReadonlyArray<string> | undefined;
};

export function runCommand(command: string, options: CommandOptions): Promise<CommandResult> {
  const startedAt = Date.now();
  return new Promise((resolve) => {
    let output = "";
    let note = "";
    const [program = "/bin/sh", ...args] = [...(options.wrapper ?? []), "/bin/sh", "-c", command];
    const child = spawn(program, args, {
      cwd: options.cwd,
      detached: true,
      env: options.env,
      stdio: ["ignore", "pipe", "pipe"]
    });
    const forget = child.pid === undefined ? undefined : options.processes?.track(child.pid, command);

    function endGroup(): void {
      if (child.pid !== undefined) killGroup(child.pid);
    }

    function append(chunk: string): void {
      output = (output + chunk).slice(-MAX_OUTPUT);
    }

    function stop(reason: string): void {
      note = `\n${reason}`;
      endGroup();
    }

    const timer = setTimeout(
      () => stop(i18next.t("errors:commandTimedOut", { seconds: options.timeoutMs / 1000 })),
      options.timeoutMs
    );
    function onAbort(): void {
      stop(i18next.t("errors:commandStopped"));
    }
    options.signal.addEventListener("abort", onAbort, { once: true });
    if (options.signal.aborted) onAbort();

    let drain: NodeJS.Timeout | undefined;
    let done = false;
    function finish(exitCode: number | null): void {
      if (done) return;
      done = true;
      clearTimeout(timer);
      clearTimeout(drain);
      options.signal.removeEventListener("abort", onAbort);
      forget?.();
      child.stdout.destroy();
      child.stderr.destroy();
      resolve({ durationMs: Date.now() - startedAt, exitCode: note ? null : exitCode, output: output + note });
    }

    child.stdout.setEncoding("utf8").on("data", append);
    child.stderr.setEncoding("utf8").on("data", append);
    child.on("error", (error) => {
      append(error.message);
      finish(null);
    });
    child.on("exit", (code) => {
      /** Whatever the command left in the background is stopped with it. */
      endGroup();
      drain = setTimeout(() => finish(code), DRAIN_MS);
    });
    child.on("close", (code) => finish(code));
  });
}
