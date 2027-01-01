import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { DEFAULT_CONTAINER_SETTINGS } from "@szumworks/shared/constants/container";
import { ContainerSettingsSchema } from "@szumworks/shared/schemas/container";
import { RunStatus } from "@szumworks/shared/types/run";
import { isUnattended } from "@szumworks/shared/utils/container";
import { beforeEach, describe, expect, test } from "vitest";
import { type Containers, createContainers, IMAGE } from "#container/containers";
import { openDocker } from "#container/docker";
import { standIn } from "#container/docker-stand-in";
import { containerRoutes } from "#container/routes";
import { details, newEngine, ok, openProject, put, result, startWorld, world } from "#engine/test-world";

startWorld();

const NIGHT = { ...DEFAULT_CONTAINER_SETTINGS, fromHour: 0, toHour: 0 };

let engineFolder: string;
let containers: Containers;

function make(dataDir = "data"): Containers {
  const { env, program } = standIn(engineFolder);
  return createContainers({
    connect: async () => ({
      ...(await openDocker(engineFolder, { ...env, PATH: `${engineFolder}:${env.PATH}` })),
      program
    }),
    database: world.storage.database,
    dataDir: path.join(world.tmp, dataDir),
    emptyDir: engineFolder,
    now: () => new Date(world.time)
  });
}

function calls(word: string): Array<Array<string>> {
  const file = path.join(engineFolder, "calls.jsonl");
  if (!existsSync(file)) return [];
  const all = readFileSync(file, "utf8").trim().split("\n");
  return all.map((line) => JSON.parse(line) as Array<string>).filter((args) => args.join(" ").startsWith(word));
}

function left(): Array<string> {
  return ["containers", "networks"].flatMap((kind) => readdirSync(path.join(engineFolder, kind)));
}

function down(isDown: boolean): void {
  const file = path.join(engineFolder, "down");
  if (isDown) writeFileSync(file, "");
  else rmSync(file, { force: true });
}

function checkout(): string {
  const folder = path.join(world.tmp, "checkout, one");
  mkdirSync(folder, { recursive: true });
  return folder;
}

function options(values: Record<string, unknown> = {}) {
  return { cwd: checkout(), env: {}, signal: new AbortController().signal, timeoutMs: 20_000, ...values };
}

beforeEach(() => {
  engineFolder = path.join(world.tmp, "engine");
  containers = make();
});

describe("one command", () => {
  test("sees the checkout and nothing else, has no rights and no network", async () => {
    const box = containers.open({ folder: checkout(), runId: "run-1" });
    const ended = await box.run("echo hello > made.txt && echo done", options());
    await box.close();
    expect(ended).toMatchObject({ exitCode: 0, output: "done\n" });
    expect(readFileSync(path.join(checkout(), "made.txt"), "utf8")).toBe("hello\n");
    const [args = []] = calls("run");
    expect(args).toEqual(
      expect.arrayContaining([
        "--network=none",
        "--read-only",
        "--cap-drop=ALL",
        "--security-opt=no-new-privileges",
        IMAGE
      ])
    );
    const mounts = args.filter((item) => item.startsWith("--mount"));
    expect(mounts).toEqual([
      `--mount="type=bind","src=${checkout()}","dst=${checkout()}"`,
      `--mount="type=bind","src=${checkout()}/.git","dst=${checkout()}/.git","readonly"`
    ]);
    expect(args.join(" ")).not.toMatch(/docker\.sock|--privileged|--volume|--publish|--network=host/);
    expect(left()).toEqual([]);
  });

  test("gets the variables it was given, and their values are in no argument", async () => {
    const box = containers.open({ folder: checkout(), runId: "run-1" });
    const env = { DOCKER_HOST: "elsewhere", SHOP_MODE: "value-of-mode" };
    const ended = await box.run("env", options({ env }));
    expect(ended.output).toContain("SHOP_MODE=value-of-mode");
    expect(ended.output).toContain("CI=true");
    expect(ended.output).not.toMatch(/SSH_AUTH_SOCK|DOCKER_|ANTHROPIC|LOGNAME/);
    expect(JSON.stringify(calls("run"))).not.toContain("value-of-mode");
  });

  test("fails with its own exit code, which is not Docker's failure", async () => {
    const box = containers.open({ folder: checkout(), runId: "run-1" });
    expect(await box.run("echo no; exit 125", options())).toMatchObject({ exitCode: 125, output: "no\n" });
  });

  test.each([
    ["too long", 1500, undefined],
    ["stopped", 20_000, 1500]
  ])("that is %s takes its container with it", async (_, timeoutMs, stopAfter) => {
    const box = containers.open({ folder: checkout(), runId: "run-1" });
    const signal = stopAfter === undefined ? new AbortController().signal : AbortSignal.timeout(stopAfter);
    const ended = await box.run("sleep 30", options({ signal, timeoutMs }));
    expect(ended.exitCode).toBeNull();
    await box.close();
    expect(left()).toEqual([]);
  });

  test("does not run when Docker is gone, and says so", async () => {
    down(true);
    const box = containers.open({ folder: checkout(), runId: "run-1" });
    await expect(box.run("touch ran", options())).rejects.toThrow("Cannot connect");
    await box.close();
    expect(existsSync(path.join(checkout(), "ran"))).toBe(false);
  });
});

test("with allowed addresses a command has a network of its own, and only a gateway leads out", async () => {
  ok(containers.configure({ ...NIGHT, hosts: ["registry.npmjs.org"] }));
  const box = containers.open({ folder: checkout(), runId: "run-1" });
  const ended = await box.run("env", options({ env: { HTTPS_PROXY: "http://elsewhere" } }));
  await box.run("true", options());
  expect(ended.output).toContain("HTTPS_PROXY=http://gateway:3128");
  const [network = []] = calls("network create");
  expect(network).toContain("--internal");
  expect(network).toContain("--opt=com.docker.network.bridge.gateway_mode_ipv4=isolated");
  const [gateway = [], command = []] = calls("run");
  expect(gateway.slice(-2)).toEqual(["--", "registry.npmjs.org"]);
  expect(gateway.some((item) => item.startsWith("--mount"))).toBe(false);
  expect(command).toContain(`--network=${network.at(-1)}`);
  expect(calls("network create")).toHaveLength(1);
  await box.close();
  expect(left()).toEqual([]);
});

test("a restart removes what the last server left, and nothing that is not its own", async () => {
  ok(containers.configure({ ...NIGHT, hosts: ["registry.npmjs.org"] }));
  await containers.open({ folder: checkout(), runId: "run-1" }).run("true", options());
  const other = make("another");
  await other.open({ folder: checkout(), runId: "run-2" }).run("true", options());
  writeFileSync(path.join(engineFolder, "containers", "postgres"), JSON.stringify({ labels: [], pid: null }));
  expect(left()).toHaveLength(5);
  /** The same server does not take away what it is using. */
  await containers.check();
  expect(left()).toHaveLength(5);

  expect(await make().check()).toBeNull();
  expect(left()).toHaveLength(3);
  expect(left()).toContain("postgres");
  expect(left().filter((name) => name.startsWith("szumworks-run-2"))).toHaveLength(2);
});

test("an engine too old to close its networks is not used", async () => {
  writeFileSync(path.join(engineFolder, "version"), "27.5.1");
  expect(await containers.check()).toContain("27.5.1");
  expect(containers.isReady()).toBe(false);
});

test("the hours go over midnight", () => {
  function at(hour: number): boolean {
    return isUnattended(DEFAULT_CONTAINER_SETTINGS, hour);
  }
  expect([21, 22, 23, 0, 6, 7, 12].map(at)).toEqual([false, true, true, true, true, false, false]);
  expect(isUnattended(NIGHT, 12)).toBe(true);
  expect(isUnattended({ ...NIGHT, isEnabled: false }, 12)).toBe(false);
});

test.each(["*.npmjs.org", "127.0.0.1", "localhost", "https://npmjs.org", "npmjs.org:22", "[::1]", "a b.com"])(
  "%s is no name of a host",
  (host) => {
    expect(ContainerSettingsSchema.safeParse({ ...NIGHT, hosts: [host] }).success).toBe(false);
  }
);

test("the routes say whether Docker is there and keep the settings", async () => {
  const app = containerRoutes({ containers });
  down(true);
  const body = JSON.stringify({ ...NIGHT, hosts: ["Registry.npmjs.org"] });
  const saved = await app.request("/api/container", { body, method: "PUT" });
  expect(await saved.json()).toMatchObject({
    docker: { isReady: false, reason: expect.stringContaining("Cannot connect") },
    image: IMAGE,
    settings: { hosts: ["registry.npmjs.org"] }
  });
  expect((await app.request("/api/container", { body: "{}", method: "PUT" })).status).toBe(422);
});

describe("a run at night", () => {
  beforeEach(async () => {
    world.containers = containers;
    await world.engine.close();
    world.engine = newEngine();
    openProject();
    ok(containers.configure(NIGHT));
    ok(world.foreman.switchTo(true));
  });

  async function look(): Promise<string | undefined> {
    await world.foreman.look();
    const [run] = ok(world.engine.list());
    if (run) await world.engine.idle(run.id);
    return run?.id;
  }

  test("does all its commands in containers, and its sessions have no shell", async () => {
    world.script.developer = [
      async (request) => {
        put(request.cwd, "app/a.txt", "good morning\n");
        const run = request.appTools.find((tool) => tool.name === "run");
        expect((await run?.run({ command: "cat app/a.txt" }))?.text).toBe("good morning");
        expect(await run?.run({ command: "ls none" })).toMatchObject({ isError: true });
        expect((await run?.run({ command: "git push" }))?.text).toContain("The server pushes");
        expect(await run?.run({ command: "pwd", folder: "../../.." })).toMatchObject({ text: request.cwd });
        const changes = request.appTools.find((tool) => tool.name === "changes");
        expect((await changes?.run({}))?.text).toContain("app/a.txt");
        expect((await changes?.run({ file: "--output=x" }))?.text).toBe("No changes.");
        return result();
      }
    ];
    const id = (await look()) ?? "";
    expect(details(id).run).toMatchObject({ isContained: true, status: RunStatus.WAITING_DECISION });
    const commands = calls("run").map((args) => args.at(-1));
    expect(commands).toEqual(expect.arrayContaining(["touch deps", "cat app/a.txt"]));
    for (const { request } of world.requests) {
      expect(request.tools).not.toContain("Bash");
      expect(request.decide("Bash", { command: "ls" }).allowed).toBe(false);
    }
    expect(left()).toEqual([]);
  });

  test("does not start without Docker and says why, and starts when Docker is back", async () => {
    down(true);
    expect(await look()).toBeUndefined();
    expect(ok(world.foreman.state()).waiting).toMatchObject([{ reason: "container" }]);
    down(false);
    const id = (await look()) ?? "";
    expect(details(id).run.isContained).toBe(true);
  });

  test("stops when Docker goes away in the middle, and never goes on outside", async () => {
    world.script.developer = [
      async (request) => {
        put(request.cwd, "app/a.txt", "good morning\n");
        down(true);
        const run = request.appTools.find((tool) => tool.name === "run");
        expect(await run?.run({ command: "touch outside" })).toMatchObject({ isError: true });
        expect(existsSync(path.join(request.cwd, "outside"))).toBe(false);
        return result();
      },
      ({ cwd }) => {
        put(cwd, "app/a.txt", "good morning\n");
        return result();
      }
    ];
    const id = (await look()) ?? "";
    expect(details(id).run).toMatchObject({ failure: { code: "container-missing" }, status: RunStatus.BLOCKED });

    /** By day, by the user's own hand, and with the setting off: it stays in its container. */
    ok(containers.configure({ ...NIGHT, isEnabled: false }));
    ok(world.engine.retry(id));
    await world.engine.idle(id);
    expect(details(id).run).toMatchObject({ failure: { code: "container-missing" }, status: RunStatus.BLOCKED });
    down(false);
    ok(world.engine.retry(id));
    await world.engine.idle(id);
    expect(details(id).run.status).toBe(RunStatus.WAITING_DECISION);
    expect(left()).toEqual([]);
  });

  test("is stopped with its container", async () => {
    world.script.developer = [
      async (request) => {
        const run = request.appTools.find((tool) => tool.name === "run");
        await run?.run({ command: "sleep 30" });
        return result();
      }
    ];
    await world.foreman.look();
    const [run] = ok(world.engine.list());
    await expect.poll(() => calls("run").some((args) => args.at(-1) === "sleep 30"), { timeout: 15_000 }).toBe(true);
    ok(await world.engine.stop(run?.id ?? ""));
    expect(left()).toEqual([]);
  });

  test("the user's own start stays on this computer", async () => {
    down(true);
    const id = ok(await world.engine.start(world.task.id)).id;
    await world.engine.idle(id);
    expect(details(id).run).toMatchObject({ isContained: false, status: RunStatus.WAITING_DECISION });
    expect(calls("run")).toEqual([]);
  });
});
