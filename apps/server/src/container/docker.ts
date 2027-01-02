import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);

const SHORT_MS = 10_000;

export type DockerAnswer = { isOk: boolean; output: string };

/** One call of the `docker` program, without a shell. */
export type Docker = {
  /** The program with the variables it is called with, for a command whose output is followed as it comes. */
  program: string;
  env: Record<string, string>;
  ask(args: ReadonlyArray<string>, options?: { timeoutMs?: number; signal?: AbortSignal }): Promise<DockerAnswer>;
};

/** Docker Desktop puts its program into the home folder, which is not on the path of a server started by an icon. */
function findProgram(base: NodeJS.ProcessEnv): string {
  const folders = [...(base.PATH ?? "").split(":"), path.join(homedir(), ".docker/bin"), "/usr/local/bin"];
  const found = folders.filter(Boolean).find((folder) => existsSync(path.join(folder, "docker")));
  return found ? path.join(found, "docker") : "docker";
}

/** The user's own choice of a Docker, as an address. */
async function findHost(program: string, base: NodeJS.ProcessEnv): Promise<string> {
  if (base.DOCKER_HOST) return base.DOCKER_HOST;
  const args = ["context", "inspect", "--format", "{{.Endpoints.docker.Host}}"];
  const answer = await run(program, args, { env: { HOME: homedir(), PATH: base.PATH ?? "" }, timeout: SHORT_MS });
  return answer.stdout.trim();
}

/**
 * Finds the program and the address once. Everything after that is called with an empty configuration, so the
 * registries the user is signed in to do not exist for it.
 */
export async function openDocker(emptyDir: string, base: NodeJS.ProcessEnv = process.env): Promise<Docker> {
  const program = findProgram(base);
  const host = await findHost(program, base);
  const env = { DOCKER_CONFIG: emptyDir, DOCKER_HOST: host, HOME: emptyDir, PATH: base.PATH ?? "" };
  return {
    async ask(args, { signal, timeoutMs = SHORT_MS } = {}) {
      try {
        const { stdout } = await run(program, [...args], {
          env,
          maxBuffer: 4 * 1024 * 1024,
          timeout: timeoutMs,
          ...(signal ? { signal } : {})
        });
        return { isOk: true, output: stdout.trim() };
      } catch (error) {
        const { message, stderr } = error as { message: string; stderr?: string };
        return { isOk: false, output: stderr?.trim() || message };
      }
    },
    env,
    program
  };
}
