import { spawn } from "node:child_process";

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
  return { ...env, PATH: pathEntries.join(":"), CI: "true", ...project };
}

export type CommandResult = { exitCode: number | null; output: string; durationMs: number };

export type CommandOptions = {
  cwd: string;
  env: Record<string, string | undefined>;
  timeoutMs: number;
  /** Aborting kills the command and everything it started. */
  signal: AbortSignal;
};

export function runCommand(command: string, options: CommandOptions): Promise<CommandResult> {
  const startedAt = Date.now();
  return new Promise((resolve) => {
    let output = "";
    let note = "";
    const child = spawn(command, {
      cwd: options.cwd,
      env: options.env,
      shell: "/bin/sh",
      detached: true,
      stdio: ["ignore", "pipe", "pipe"]
    });

    function killGroup(): void {
      if (child.pid === undefined) return;
      try {
        process.kill(-child.pid, "SIGKILL");
      } catch {
        /** The group has already ended. */
      }
    }

    function append(chunk: string): void {
      output = (output + chunk).slice(-MAX_OUTPUT);
    }

    function stop(reason: string): void {
      note = reason;
      killGroup();
    }

    const timer = setTimeout(() => stop(`\nPrzerwano po ${options.timeoutMs / 1000} s.`), options.timeoutMs);
    function onAbort(): void {
      stop("\nPrzerwano.");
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
      child.stdout.destroy();
      child.stderr.destroy();
      resolve({ exitCode: note ? null : exitCode, output: output + note, durationMs: Date.now() - startedAt });
    }

    child.stdout.setEncoding("utf8").on("data", append);
    child.stderr.setEncoding("utf8").on("data", append);
    child.on("error", (error) => {
      append(error.message);
      finish(null);
    });
    child.on("exit", (code) => {
      /** Whatever the command left in the background is stopped with it. */
      killGroup();
      drain = setTimeout(() => finish(code), DRAIN_MS);
    });
    child.on("close", (code) => finish(code));
  });
}
