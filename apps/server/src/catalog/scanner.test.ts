import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync
} from "node:fs";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { serve } from "@hono/node-server";
import { ApiPath } from "@szumworks/shared/constants/api";
import { DEFAULT_LINES } from "@szumworks/shared/constants/project";
import type { Project } from "@szumworks/shared/schemas/project";
import { afterEach, beforeEach, expect, test } from "vitest";
import type { AgentEnd } from "#adapters/agent-runner";
import { createGateRunner } from "#catalog/gate";
import { createCatalogRepository } from "#catalog/repository";
import { catalogRoutes } from "#catalog/routes";
import { lineOf } from "#catalog/scan-answer";
import { answer, moduleAnswer, reads, type ScanWork, scriptedAgent } from "#catalog/scan-script";
import { createScanner, type ScannerOptions } from "#catalog/scanner";
import { openStorage } from "#system/storage";

const CI = `name: checks
env:
  DATABASE_URL: postgres://ci:hunter22@localhost/app
  SKIP_ENV_VALIDATION: "true"
jobs:
  test:
    steps:
      - run: corepack pnpm install --frozen-lockfile
      - run: task verify
`;

const FILES = {
  ".claude/agents/go-dev.md": "---\nname: go-dev\ndescription: Writes Go\n---\n",
  ".env.example": "API_KEY=abc-example\n",
  ".github/workflows/ci.yml": CI,
  "README.md": "Start it with `task serve`, then open http://localhost:8080/app\n",
  "services/api/go.mod": "module example.test/api\n\ngo 1.26\n",
  "services/api/Taskfile.yml": "tasks:\n  lint:\n    cmd: golangci-lint run\n",
  "services/web/go.mod": "module example.test/web\nrequire example.test/api v0.0.0\n"
};

let tmp: string;
let repo: string;
let options: Omit<ScannerOptions, "agents">;

function git(...args: Array<string>): string {
  return execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.test", ...args], {
    cwd: repo,
    encoding: "utf8"
  }).trim();
}

function put(file: string, content: string): void {
  mkdirSync(path.dirname(path.join(repo, file)), { recursive: true });
  writeFileSync(path.join(repo, file), content);
}

beforeEach(() => {
  tmp = realpathSync(mkdtempSync(path.join(tmpdir(), "szumworks-scan-")));
  repo = path.join(tmp, "shop");
  mkdirSync(repo);
  git("init", "--initial-branch=main");
  for (const [file, content] of Object.entries(FILES)) put(file, content);
  git("add", ".");
  git("commit", "-m", "init");
  const dataDir = path.join(tmp, "home");
  options = {
    claudeDir: path.join(tmp, "claude"),
    dataDir,
    transcriptsDir: path.join(dataDir, "transcripts"),
    worktreesDir: path.join(dataDir, "worktrees")
  };
});

afterEach(() => rmSync(tmp, { force: true, recursive: true }));

async function scan(
  works: [ScanWork, ...Array<ScanWork>],
  extra: { project?: Project; signal?: AbortSignal; limits?: ScannerOptions["limits"] } = {}
) {
  const { requests, runner } = scriptedAgent(...works);
  const { limits, signal = new AbortController().signal, ...rest } = extra;
  const scanner = createScanner({ ...options, agents: runner, ...(limits ? { limits } : {}) });
  const [error, result] = await scanner.scan(repo, { ...rest, signal });
  if (error) throw error;
  return { requests, result };
}

/** Nothing of a scan may stay in the user's repository or in the data folder. */
function expectClean(): void {
  expect(readdirSync(options.worktreesDir)).toEqual([]);
  expect(git("worktree", "list").split("\n")).toHaveLength(1);
}

const API = moduleAnswer("services/api", {
  agents: { developer: "go-dev" },
  gateCommands: [
    { file: "services/api/Taskfile.yml", quote: "cmd: golangci-lint run", replaces: null, value: "golangci-lint run" }
  ],
  name: "api",
  technology: { file: "services/api/go.mod", quote: "go 1.26", value: "Go" }
});

test("proposes what the model found, with the file and line behind each value", async () => {
  const { requests, result } = await scan([
    () =>
      answer({
        conflicts: ["README.md and ci.yml name other commands"],
        gateCommands: [
          { file: ".github/workflows/ci.yml", quote: "- run: task verify", replaces: null, value: "task verify" }
        ],
        modules: [
          API,
          moduleAnswer("services/web/", {
            dependsOn: [
              { file: "services/web/go.mod", quote: "require example.test/api v0.0.0", value: "services/api" }
            ]
          })
        ],
        prepareCommand: {
          file: ".github/workflows/ci.yml",
          quote: "- run: corepack  pnpm install --frozen-lockfile",
          value: "corepack pnpm install --frozen-lockfile"
        },
        startCommand: { file: "README.md", quote: "Start it with `task serve`", value: "task serve" },
        startUrl: { file: "README.md", quote: "http://localhost:8080/app", value: "http://localhost:8080/app" }
      })
  ]);

  expect(result).toMatchObject({
    branches: ["main"],
    conflicts: ["README.md and ci.yml name other commands"],
    problem: null,
    ref: "main"
  });
  expect(result.input).toMatchObject({
    gateCommands: ["task verify"],
    lines: DEFAULT_LINES,
    mainBranch: "main",
    modules: [
      {
        agents: { developer: "go-dev" },
        gateCommands: ["golangci-lint run"],
        name: "api",
        path: "services/api",
        technology: "Go"
      },
      { agents: {}, dependsOn: ["services/api"], path: "services/web" }
    ],
    name: "shop",
    prepareCommand: "corepack pnpm install --frozen-lockfile",
    startCommand: "task serve",
    startUrl: "http://localhost:8080/app"
  });
  expect(result.sources).toContainEqual({
    field: "gate",
    file: ".github/workflows/ci.yml",
    line: 9,
    module: null,
    replaces: null,
    value: "task verify"
  });
  expect(requests).toHaveLength(1);
  expect(requests[0]).toMatchObject({ model: "sonnet", plugins: [], tools: ["Read", "Glob", "Grep"] });
  expectClean();
});

test("the model reads the main branch and nothing outside its copy", async () => {
  git("switch", "-c", "wip");
  put("README.md", "unfinished");
  let seen = "";

  const { requests } = await scan([
    ({ cwd }) => {
      seen = readFileSync(path.join(cwd, "README.md"), "utf8");
      return answer();
    }
  ]);

  const [request] = requests;
  expect(seen).toBe(FILES["README.md"]);
  expect(request?.decide("Read", { file_path: path.join(request.cwd, ".env.example") }).allowed).toBe(true);
  expect(request?.decide("Read", { file_path: path.join(repo, "README.md") }).allowed).toBe(false);
  expect(request?.decide("Bash", { command: "ls" }).allowed).toBe(false);
  expect(request?.decide("Write", { file_path: path.join(request.cwd, "a") }).allowed).toBe(false);
  expect(readFileSync(path.join(repo, "README.md"), "utf8")).toBe("unfinished");
});

test("leaves empty what the commit does not bear out", async () => {
  put("local.txt", "task local");
  const file = ".github/workflows/ci.yml";

  const { result } = await scan([
    () =>
      answer({
        gateCommands: [
          { file, quote: "- run: task lint", replaces: null, value: "task lint" },
          { file: "nowhere.yml", quote: "task verify", replaces: null, value: "task nowhere" },
          { file: "local.txt", quote: "task local", replaces: null, value: "task local" },
          { file: "../shop/README.md", quote: "task serve", replaces: null, value: "task outside" },
          { file, quote: "-", replaces: null, value: "task short" },
          { file, quote: "task verify", replaces: null, value: "task verify\nrm -rf ." },
          { file, quote: "task verify", replaces: null, value: "task verify && git push" },
          { file, quote: "task verify", replaces: null, value: "task verify" }
        ],
        modules: [moduleAnswer(".", { technology: { file, quote: "uses: setup-go", value: "Go" } })],
        prepareCommand: { file, quote: "npm ci", value: "npm ci" },
        startCommand: { file: "README.md", quote: "task serve", value: "task serve" },
        startUrl: { file: "README.md", quote: "localhost:8080", value: "https://example.com" }
      })
  ]);

  expect(result.problem).toBeNull();
  expect(result.input).toMatchObject({
    gateCommands: ["task verify"],
    prepareCommand: "",
    startCommand: "task serve",
    startUrl: ""
  });
  expect(result.input.modules[0]?.technology).toBe("");
});

test("drops folders, dependencies and agents that do not exist", async () => {
  const { result } = await scan([
    () =>
      answer({
        modules: [
          moduleAnswer("services/api", {
            agents: { developer: "go-dev", qa: "made-up" },
            dependsOn: [{ file: "services/api/go.mod", quote: "module example.test/api", value: "services/billing" }]
          }),
          moduleAnswer("services/billing"),
          moduleAnswer("../other"),
          moduleAnswer("services/api/")
        ]
      })
  ]);

  expect(result.input.modules).toHaveLength(1);
  expect(result.input.modules[0]).toMatchObject({
    agents: { developer: "go-dev" },
    dependsOn: [],
    path: "services/api"
  });
});

test("gives a variable a value only when it is plainly harmless", async () => {
  const file = ".github/workflows/ci.yml";
  const { result } = await scan([
    () =>
      answer({
        variables: [
          { file, name: "SKIP_ENV_VALIDATION", quote: "SKIP_ENV_VALIDATION:", value: "true" },
          {
            file,
            name: "DATABASE_URL",
            quote: "DATABASE_URL: postgres",
            value: "postgres://ci:hunter22@localhost/app"
          },
          { file: ".env.example", name: "API_KEY", quote: "API_KEY=abc-example", value: "abc-example" },
          { file, name: "NOT A NAME", quote: "env:", value: null }
        ]
      })
  ]);

  expect(result.input.env).toEqual({ API_KEY: "", DATABASE_URL: "", SKIP_ENV_VALIDATION: "true" });
  expect(JSON.stringify(result)).not.toMatch(/hunter22|abc-example/);
});

test.each<{ end: AgentEnd; problem: RegExp; sessions: number }>([
  { end: { detail: "", kind: "signed-out" }, problem: /claude auth login/, sessions: 1 },
  { end: { kind: "usage-limit", resetsAt: null }, problem: /Limit użycia/, sessions: 1 },
  { end: { kind: "limit", limit: "time" }, problem: /za długo/, sessions: 1 },
  { end: { detail: "broken", isTransient: true, kind: "failed" }, problem: /broken/, sessions: 2 },
  { end: { kind: "result", output: { modules: "none" } }, problem: /nie zwrócił/, sessions: 2 },
  { end: answer({ modules: [moduleAnswer("nowhere")] }), problem: /nie zwrócił/, sessions: 2 }
])("without an answer ($end.kind) it still returns what git knows", async ({ end, problem, sessions }) => {
  const { requests, result } = await scan([() => end]);

  expect(result.problem).toMatch(problem);
  expect(result.commit).toBe(git("rev-parse", "main"));
  expect(result.input).toMatchObject({
    env: {},
    gateCommands: [],
    modules: [{ agents: {}, gateCommands: [], name: "shop", path: "." }]
  });
  expect(result.sources).toEqual([]);
  expect(requests).toHaveLength(sessions);
  expectClean();
});

test("a second try gets only what the first one left", async () => {
  const { requests, result } = await scan([() => ({ detail: "", kind: "no-result" }), () => answer()], {
    limits: { maxCostUsd: 1, maxTurns: 20, timeoutMs: 60_000 }
  });

  expect(result.problem).toBeNull();
  expect(requests.map(({ limits }) => [limits.maxCostUsd, limits.maxTurns])).toEqual([
    [1, 20],
    [0.9, 15]
  ]);
});

/** A project as it is stored, with a command that holds one of its secrets. */
function project(): Project {
  return {
    description: "",
    enabled: true,
    env: { API_TOKEN: "s3cr3t-value", NODE_ENV: "test" },
    folderState: "ok",
    gateCommands: ["task verify --token s3cr3t-value", "task old"],
    id: "p1",
    lines: DEFAULT_LINES,
    mainBranch: "main",
    modules: [
      {
        agents: {},
        dependsOn: [],
        gateCommands: [],
        implementer: null,
        name: "shop",
        path: ".",
        profileId: "other",
        technology: "Go"
      }
    ],
    name: "shop",
    path: repo,
    pathLabel: repo,
    prepareCommand: "",
    remoteUrl: null,
    startCommand: "",
    startUrl: "",
    status: "ready"
  };
}

test("scanning again shows the model the configuration without its secrets and puts them back", async () => {
  const file = ".github/workflows/ci.yml";
  const { requests, result } = await scan(
    [
      () =>
        answer({
          gateCommands: [
            { file, quote: "task verify", replaces: null, value: "task verify --token [API_TOKEN]" },
            { file, quote: "task verify", replaces: "task old", value: "task new" },
            { file, quote: "task verify", replaces: "task unknown", value: "task other" }
          ]
        })
    ],
    { project: project() }
  );

  expect(requests[0]?.prompt).toContain("task verify --token [API_TOKEN]");
  expect(requests[0]?.prompt).not.toContain("s3cr3t-value");
  expect(result.input.gateCommands).toEqual(["task verify --token s3cr3t-value", "task new", "task other"]);
  expect(result.sources.map(({ replaces }) => replaces)).toEqual([null, "task old", null]);
});

test("stops with the one who asked and removes the copy", async () => {
  const controller = new AbortController();

  const { requests, result } = await scan(
    [
      (request) => {
        controller.abort();
        return reads(request);
      }
    ],
    { signal: controller.signal }
  );

  expect(requests).toHaveLength(1);
  expect(result.problem).not.toBeNull();
  expectClean();
});

test("closing the connection ends the session", async () => {
  const [error, storage] = await openStorage(options.dataDir);
  if (error) throw error;
  const started = Promise.withResolvers<void>();
  const ended = Promise.withResolvers<void>();
  const { runner } = scriptedAgent(async (request) => {
    started.resolve();
    const end = await reads(request);
    ended.resolve();
    return end;
  });
  const scanner = createScanner({ ...options, agents: runner });
  const repository = createCatalogRepository(storage.database);
  const gate = createGateRunner({ repository, worktreesDir: options.worktreesDir });
  const app = catalogRoutes({ gate, repository, scanner });
  const server = serve({ fetch: app.fetch, hostname: "127.0.0.1", port: 0 });
  await new Promise((resolve) => server.once("listening", resolve));
  const { port } = server.address() as AddressInfo;
  const controller = new AbortController();

  const response = fetch(`http://127.0.0.1:${port}${ApiPath.PROJECT_SCAN}`, {
    body: JSON.stringify({ path: repo }),
    headers: { "content-type": "application/json" },
    method: "POST",
    signal: controller.signal
  });
  await started.promise;
  controller.abort();

  await expect(response).rejects.toThrow();
  await ended.promise;
  await scanner.stop();
  expectClean();
  server.close();
  storage.close();
});

test("closing the app ends a scan and starts no other", async () => {
  const started = Promise.withResolvers<void>();
  const { runner } = scriptedAgent((request) => {
    started.resolve();
    return reads(request);
  });
  const scanner = createScanner({ ...options, agents: runner });
  const running = scanner.scan(repo, { signal: new AbortController().signal });
  await started.promise;

  await scanner.stop();

  expectClean();
  expect((await running)[1]?.problem).not.toBeNull();
  const [error] = await scanner.scan(repo, { signal: new AbortController().signal });
  expect(error?.code).toBe("unavailable");
});

test("after a crash removes the copies left behind, and only those", async () => {
  mkdirSync(options.worktreesDir, { recursive: true });
  const left = path.join(options.worktreesDir, "scan-left");
  const broken = path.join(options.worktreesDir, "scan-broken");
  const run = path.join(options.worktreesDir, "run-1");
  git("worktree", "add", "--detach", left, "main");
  mkdirSync(broken);
  mkdirSync(run);
  const started = Promise.withResolvers<void>();
  const { requests, runner } = scriptedAgent((request) => {
    started.resolve();
    return reads(request);
  });
  const scanner = createScanner({ ...options, agents: runner });
  const running = scanner.scan(repo, { signal: new AbortController().signal });
  await started.promise;

  await scanner.recover();

  expect(existsSync(left)).toBe(false);
  expect(existsSync(broken)).toBe(false);
  expect(existsSync(run)).toBe(true);
  expect(existsSync(requests[0]?.cwd ?? "")).toBe(true);
  await scanner.stop();
  await running;
  expect(git("worktree", "list").split("\n")).toHaveLength(1);
});

test.each([
  { line: 1, quote: "first line" },
  { line: 3, quote: "  third\tline " },
  { line: 1, quote: "line third" },
  { line: null, quote: "fourth line" },
  { line: null, quote: "  " },
  { line: null, quote: "{}" }
])("finds the quote $quote on line $line", ({ line, quote }) => {
  expect(lineOf("first line\n\n  third   line\n", quote)).toBe(line);
});
