import { spawn } from "node:child_process";
import {
  appendFileSync,
  chmodSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync
} from "node:fs";
import path from "node:path";

/*
 * Stands in for Docker in tests: the same words, with a folder in the place of the engine and a plain process in the
 * place of a container. Like the real one it goes on with a container when the program that asked for it is killed.
 */

type Thing = { labels: Array<string>; pid: number | null };

/** Makes the program in a folder and returns what the server would find. */
export function standIn(folder: string): { env: Record<string, string>; program: string } {
  mkdirSync(path.join(folder, "containers"), { recursive: true });
  mkdirSync(path.join(folder, "networks"), { recursive: true });
  const program = path.join(folder, "docker");
  writeFileSync(program, `#!/bin/sh\nexec "${process.execPath}" "${import.meta.filename}" "$@"\n`);
  chmodSync(program, 0o755);
  return { env: { DOCKER_CONFIG: folder, DOCKER_HOST: folder, HOME: folder, PATH: process.env.PATH ?? "" }, program };
}

function main(folder: string, args: ReadonlyArray<string>): void {
  const [word = "", second = ""] = args;
  appendFileSync(path.join(folder, "calls.jsonl"), `${JSON.stringify(args)}\n`);

  function fail(message: string, code = 1): never {
    process.stderr.write(`${message}\n`);
    process.exit(code);
  }
  function valuesOf(name: string): Array<string> {
    return args.filter((item) => item.startsWith(`${name}=`)).map((item) => item.slice(name.length + 1));
  }
  function fileOf(kind: "containers" | "networks", name: string): string {
    return path.join(folder, kind, name);
  }
  function save(kind: "containers" | "networks", name: string, thing: Thing): void {
    writeFileSync(fileOf(kind, name), JSON.stringify(thing));
  }
  function list(kind: "containers" | "networks"): void {
    const label = (args[args.indexOf("--filter") + 1] ?? "").slice("label=".length);
    for (const name of readdirSync(path.join(folder, kind))) {
      const { labels } = JSON.parse(readFileSync(fileOf(kind, name), "utf8")) as Thing;
      if (labels.includes(label)) process.stdout.write(`${name}\n`);
    }
  }

  if (existsSync(path.join(folder, "down"))) fail("Cannot connect to the Docker daemon", word === "run" ? 125 : 1);
  const last = args.at(-1) ?? "";
  switch (word === "network" ? `network ${second}` : word) {
    case "version": {
      const file = path.join(folder, "version");
      process.stdout.write(existsSync(file) ? readFileSync(file, "utf8") : "28.3.0");
      return;
    }
    case "logs":
      process.stdout.write("gateway is listening");
      return;
    case "ps":
      list("containers");
      return;
    case "network ls":
      list("networks");
      return;
    case "network create":
      save("networks", last, { labels: valuesOf("--label"), pid: null });
      return;
    case "network rm":
      if (!existsSync(fileOf("networks", last))) fail(`No such network: ${last}`);
      rmSync(fileOf("networks", last));
      return;
    case "rm": {
      const file = fileOf("containers", last);
      if (!existsSync(file)) fail(`No such container: ${last}`);
      const { pid } = JSON.parse(readFileSync(file, "utf8")) as Thing;
      if (pid !== null) process.kill(-pid, "SIGKILL");
      rmSync(file);
      process.stdout.write(last);
      return;
    }
    case "run": {
      const [name = ""] = valuesOf("--name");
      const labels = valuesOf("--label");
      if (args.includes("--detach")) {
        save("containers", name, { labels, pid: null });
        return;
      }
      const env = valuesOf("--env").map((item): [string, string] => {
        const [key = "", value] = item.split("=");
        return [key, value ?? process.env[key] ?? ""];
      });
      const child = spawn("/bin/sh", ["-c", last], {
        cwd: valuesOf("--workdir")[0],
        detached: true,
        env: { PATH: process.env.PATH, ...Object.fromEntries(env) },
        stdio: ["ignore", "inherit", "inherit"]
      });
      save("containers", name, { labels, pid: child.pid ?? null });
      child.on("exit", (code) => {
        rmSync(fileOf("containers", name), { force: true });
        process.exit(code ?? 137);
      });
      return;
    }
    default:
  }
}

if (import.meta.main) main(process.env.DOCKER_HOST ?? "", process.argv.slice(2));
