import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  writeFileSync
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { ApiPath } from "@szumworks/shared/constants/api";
import type { GateRun, GateRunSummary, Project, ProjectInput, ScanResult } from "@szumworks/shared/schemas/project";
import { afterEach, beforeEach, expect, test } from "vitest";
import { commandEnv, runCommand } from "#catalog/command";
import { createGateRunner, type GateRunner } from "#catalog/gate";
import { type CatalogRepository, createCatalogRepository } from "#catalog/repository";
import { catalogRoutes } from "#catalog/routes";
import { answer, moduleAnswer, scriptedAgent } from "#catalog/scan-script";
import { createScanner } from "#catalog/scanner";
import { createApp } from "#http/app";
import { openStorage, type Storage } from "#system/storage";

const HOST = "127.0.0.1:4310";

let tmp: string;
let repo: string;
let home: string;
let storage: Storage;
let gate: GateRunner;
let repository: CatalogRepository;
let app: ReturnType<typeof createApp>;

function git(...args: Array<string>): string {
  return execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.test", ...args], {
    cwd: repo,
    encoding: "utf8"
  }).trim();
}

/** HEAD, branch, every file's state and the worktrees: what a gate run must leave as it was. */
function repositoryState(): string {
  return [
    git("rev-parse", "HEAD"),
    git("branch", "--show-current"),
    git("status", "--porcelain", "--ignored"),
    git("branch", "--list"),
    git("worktree", "list")
  ].join("\n--\n");
}

/** Reads `package.json` in the folder it was given, as a model would. */
const { requests, runner } = scriptedAgent(({ cwd }) => {
  const file = "package.json";
  const { name } = JSON.parse(readFileSync(path.join(cwd, file), "utf8")) as { name: string };
  const gateCommands = [{ file, quote: '"test":"echo ok"', replaces: null, value: "npm run test" }];
  return answer({ modules: [moduleAnswer(".", { gateCommands, name })] });
});

beforeEach(async () => {
  tmp = realpathSync(mkdtempSync(path.join(tmpdir(), "szumworks-catalog-")));
  repo = path.join(tmp, "repo");
  home = path.join(tmp, "home");
  mkdirSync(repo);
  git("init", "--initial-branch=main");
  writeFileSync(path.join(repo, "package.json"), JSON.stringify({ name: "demo", scripts: { test: "echo ok" } }));
  git("add", ".");
  git("commit", "-m", "init");
  /** The user's own unfinished work on another branch. */
  git("switch", "-c", "wip");
  writeFileSync(path.join(repo, "notes.txt"), "uncommitted");

  const [error, opened] = await openStorage(home);
  if (error) throw error;
  storage = opened;
  repository = createCatalogRepository(storage.database);
  gate = createGateRunner({ repository, worktreesDir: storage.worktreesDir });
  app = createApp({
    ports: [4310],
    routes: catalogRoutes({
      gate,
      repository,
      scanner: createScanner({
        agents: runner,
        claudeDir: path.join(tmp, "claude"),
        dataDir: home,
        transcriptsDir: storage.transcriptsDir,
        worktreesDir: storage.worktreesDir
      })
    }),
    status: () => storage.status(),
    webDir: tmp
  });
});

afterEach(async () => {
  await gate.stop();
  storage.close();
  rmSync(tmp, { force: true, recursive: true });
});

async function call<T>(method: string, url: string, body?: unknown): Promise<{ status: number; data: T }> {
  const response = await app.request(url, {
    headers: { "content-type": "application/json", host: HOST },
    method,
    ...(body === undefined ? {} : { body: JSON.stringify(body) })
  });
  return { data: (await response.json()) as T, status: response.status };
}

async function addProject(changes: Partial<ProjectInput> = {}): Promise<Project> {
  const scan = await call<ScanResult>("POST", ApiPath.PROJECT_SCAN, { path: repo });
  const created = await call<Project>("POST", ApiPath.PROJECTS, { ...scan.data.input, ...changes });
  expect(created.status).toBe(200);
  return created.data;
}

async function runGate(project: Project): Promise<GateRun> {
  const started = await call<GateRun>("POST", `${ApiPath.PROJECTS}/${project.id}/gate-runs`);
  expect(started.status).toBe(200);
  await gate.wait(project.id);
  const details = await call<{ latestRun: GateRun }>("GET", `${ApiPath.PROJECTS}/${project.id}`);
  return details.data.latestRun;
}

async function status(project: Project): Promise<string> {
  const details = await call<{ project: Project }>("GET", `${ApiPath.PROJECTS}/${project.id}`);
  return details.data.project.status;
}

test("scans the main branch, not the branch that is checked out", async () => {
  git("add", "notes.txt");
  git("commit", "-m", "wip");
  writeFileSync(path.join(repo, "package.json"), JSON.stringify({ name: "other", scripts: {} }));

  const { data } = await call<ScanResult>("POST", ApiPath.PROJECT_SCAN, { path: repo });

  expect(data).toMatchObject({ branches: ["main", "wip"], ref: "main", remoteUrl: null });
  expect(data.input.modules[0]).toMatchObject({ gateCommands: ["npm run test"], name: "demo" });
});

test("a green gate runs in a separate worktree and leaves the repository as it was", async () => {
  const project = await addProject({
    env: { GREETING: "hi" },
    gateCommands: ["pwd", "git rev-parse --abbrev-ref HEAD"]
  });
  const before = repositoryState();

  const run = await runGate(project);

  expect(run.status).toBe("passed");
  expect(run.steps.map((step) => step.status)).toEqual(["passed", "passed", "passed"]);
  expect(run.steps[0]?.output).toContain(storage.worktreesDir);
  expect(run.steps[1]?.output.trim()).toBe("HEAD");
  expect(await status(project)).toBe("ready");
  expect(repositoryState()).toBe(before);
  expect(readdirSync(storage.worktreesDir)).toEqual([]);
});

test("a red gate marks the project to be fixed and still runs the later steps", async () => {
  const project = await addProject({ gateCommands: ["echo broken && exit 3", "echo later"] });

  const run = await runGate(project);

  expect(run.status).toBe("failed");
  expect(run.steps[0]).toMatchObject({ exitCode: 3, output: "broken\n", status: "failed" });
  expect(run.steps[1]?.status).toBe("passed");
  /** One after another, so the page can say how long the one under way takes. */
  expect(Date.parse(run.steps[1]?.startedAt ?? "")).toBeGreaterThanOrEqual(Date.parse(run.steps[0]?.startedAt ?? ""));
  expect(await status(project)).toBe("needs-fix");
});

test("a failed preparation skips the gate", async () => {
  const project = await addProject({ prepareCommand: "exit 1" });

  const run = await runGate(project);

  expect(run.steps.map((step) => step.status)).toEqual(["failed", "skipped"]);
});

test("refuses a second run while one is going", async () => {
  const project = await addProject({ gateCommands: ["sleep 1"] });
  const url = `${ApiPath.PROJECTS}/${project.id}/gate-runs`;

  const [first, second] = await Promise.all([call("POST", url), call("POST", url)]);

  expect([first.status, second.status].sort((a, b) => a - b)).toEqual([200, 409]);
});

test("stopping the server interrupts a run and removes its worktree", async () => {
  const project = await addProject({ gateCommands: ["sleep 30"] });
  await call("POST", `${ApiPath.PROJECTS}/${project.id}/gate-runs`);

  await gate.stop();

  const details = await call<{ latestRun: GateRun }>("GET", `${ApiPath.PROJECTS}/${project.id}`);
  expect(details.data.latestRun.status).toBe("interrupted");
  expect(git("worktree", "list").split("\n")).toHaveLength(1);
});

test("starts no run after the server began stopping", async () => {
  const project = await addProject({ gateCommands: ["true"] });
  await gate.stop();

  const [error] = await gate.start(project);

  expect(error?.code).toBe("unavailable");
});

test("rejects the same folder twice and a module path outside the repository", async () => {
  const project = await addProject();

  const again = await call("POST", ApiPath.PROJECTS, project);
  const outside = await call("POST", ApiPath.PROJECTS, {
    ...project,
    modules: [{ ...project.modules[0], path: "../other" }]
  });

  expect(again.status).toBe(409);
  expect(outside.status).toBe(422);
});

test("shows the folder from the home folder, and the whole path outside it", async () => {
  const project = await addProject();
  const inHome = createCatalogRepository(storage.database, tmp).find(project.id);

  expect(project.pathLabel).toBe(repo);
  expect(inHome[1]?.pathLabel).toBe("~/repo");
});

test("keeps a project whose folder moved, and lets it point at the new one", async () => {
  const project = await addProject({ enabled: false });
  const moved = path.join(tmp, "moved");
  renameSync(repo, moved);

  const listed = await call<Array<Project>>("GET", ApiPath.PROJECTS);
  const kept = await call<Project>("PUT", `${ApiPath.PROJECTS}/${project.id}`, { ...project, name: "kept" });
  const repointed = await call<Project>("PUT", `${ApiPath.PROJECTS}/${project.id}`, { ...project, path: moved });

  expect(listed.data[0]?.folderState).toBe("missing");
  expect(kept.data).toMatchObject({ folderState: "missing", name: "kept" });
  expect(repointed.data).toMatchObject({ folderState: "ok", path: moved });
});

test("keeps the user's description without making the gate result stale", async () => {
  const project = await addProject();
  await runGate(project);

  await call("PUT", `${ApiPath.PROJECTS}/${project.id}`, { ...project, description: "  A demo shop " });

  const details = await call<{ project: Project }>("GET", `${ApiPath.PROJECTS}/${project.id}`);
  expect(details.data.project).toMatchObject({ description: "A demo shop", status: "ready" });
});

test("removing a project leaves its repository on disk", async () => {
  const project = await addProject();

  const removed = await call("DELETE", `${ApiPath.PROJECTS}/${project.id}`);

  expect(removed.status).toBe(200);
  expect((await call<Array<Project>>("GET", ApiPath.PROJECTS)).data).toEqual([]);
  expect(existsSync(path.join(repo, "package.json"))).toBe(true);
});

test("scanning a project again shows its configuration to the model", async () => {
  const project = await addProject({ gateCommands: ["npm run everything"] });

  const again = await call("POST", ApiPath.PROJECT_SCAN, { path: repo, projectId: project.id });
  const unknown = await call("POST", ApiPath.PROJECT_SCAN, { path: repo, projectId: "missing" });

  expect([again.status, unknown.status]).toEqual([200, 404]);
  expect(requests.at(-1)?.prompt).toContain("npm run everything");
});

test("gives a command a clean environment and stops it at the time limit", async () => {
  const env = commandEnv(
    { HOME: "/h", npm_config_prefix: "/x", PATH: "/usr/bin:/x/node_modules/.bin:/bin", SZUMWORKS_HOME: "/y" },
    { EXTRA: "1" }
  );

  const result = await runCommand("echo started; sleep 30", {
    cwd: tmp,
    env,
    signal: new AbortController().signal,
    timeoutMs: 300
  });

  expect(env).toEqual({ CI: "true", EXTRA: "1", HOME: "/h", PATH: "/usr/bin:/bin" });
  expect(result).toMatchObject({ exitCode: null, output: expect.stringContaining("started") });
  expect(result.durationMs).toBeLessThan(5000);
});

test("a run says nothing about a gate edited while it ran", async () => {
  const project = await addProject({ gateCommands: ["sleep 1"] });
  await call("POST", `${ApiPath.PROJECTS}/${project.id}/gate-runs`);

  await call("PUT", `${ApiPath.PROJECTS}/${project.id}`, { ...project, gateCommands: ["exit 1"] });
  await gate.wait(project.id);

  expect(await status(project)).toBe("unchecked");
});

/** A finished run stored as the gate stores it, `minute` minutes into the hour. */
function saveRun(projectId: string, minute: number, steps: GateRun["steps"] = []): string {
  const id = `${projectId}-${minute}`;
  const at = new Date(Date.UTC(2026, 2, 2, 10, minute)).toISOString();
  const status = steps.some((step) => step.status === "failed") ? "failed" : "passed";
  repository.saveRun({
    commit: "41f78d7",
    finishedAt: at,
    id,
    projectId,
    ref: "origin/main",
    startedAt: at,
    status,
    steps
  });
  return id;
}

function step(command: string, status: GateRun["steps"][number]["status"]): GateRun["steps"][number] {
  return { command, cwd: ".", durationMs: 10, exitCode: 0, module: null, output: "secret output", status };
}

test("lists the newest 20 runs of the project without their steps", async () => {
  const project = await addProject();
  const [error, other] = repository.create({ ...project, path: path.join(tmp, "other") }, null);
  expect(error).toBeNull();
  saveRun(other?.id ?? "", 59);
  for (let minute = 0; minute < 20; minute++) saveRun(project.id, minute);
  saveRun(project.id, 20, [step("npm ci", "passed"), step("npm run test", "failed"), step("npm run build", "failed")]);

  const { data } = await call<Array<GateRunSummary>>("GET", `${ApiPath.PROJECTS}/${project.id}/gate-runs`);

  expect(data.map((run) => run.id)).toEqual(Array.from({ length: 20 }, (_, index) => `${project.id}-${20 - index}`));
  expect(data[0]).toMatchObject({ failedCommand: "npm run test", status: "failed" });
  expect(data[1]).toMatchObject({ failedCommand: null, status: "passed" });
  expect(data[0]).not.toHaveProperty("steps");
  expect(JSON.stringify(data)).not.toContain("secret output");
});

test("has no run history for a project that does not exist", async () => {
  const response = await call("GET", `${ApiPath.PROJECTS}/missing/gate-runs`);

  expect(response.status).toBe(404);
});
