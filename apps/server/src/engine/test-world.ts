import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { AgentCatalog } from "@szumworks/shared/agent-catalog";
import { DEFAULT_LINES } from "@szumworks/shared/project";
import { type AgentResult, CiState, type RunDetails } from "@szumworks/shared/run";
import { type Result, ServiceError, ServiceErrorCode } from "@szumworks/shared/service-error";
import type { Task } from "@szumworks/shared/task";
import { MemberRole } from "@szumworks/shared/team";
import { afterEach, beforeEach } from "vitest";
import {
  type AgentEnd,
  type AgentOutcome,
  type AgentRequest,
  type AgentRunner,
  NOTHING_SPENT
} from "#adapters/agent-runner";
import type { CodeHost, PullRequest } from "#adapters/code-host";
import { createTaskRepository, type TaskRepository } from "#board/repository";
import { type CatalogRepository, createCatalogRepository } from "#catalog/repository";
import { createEngine, type Engine } from "#engine/engine";
import { createRunRepository, type RunRepository } from "#engine/repository";
import { openStorage, type Storage } from "#system/storage";
import { createTeamRepository, type TeamRepository } from "#team/repository";

export type Work = (request: AgentRequest) => AgentEnd | Promise<AgentEnd>;

type World = {
  tmp: string;
  repo: string;
  remote: string;
  storage: Storage;
  projects: CatalogRepository;
  tasks: TaskRepository;
  team: TeamRepository;
  runs: RunRepository;
  engine: Engine;
  task: Task;
  time: number;
  /** What each role does, one entry per session; the last one repeats. */
  script: Record<"developer" | "tester" | "reviewer", Array<Work>>;
  requests: Array<{ role: string; request: AgentRequest }>;
  missing: Array<string>;
  github: { isDown: boolean; ci: CiState; state: PullRequest["state"]; merged: Array<string>; opened: Array<string> };
};

/** Made anew for every test. */
export const world = {} as World;

export const CATALOG: AgentCatalog = { entries: [], errors: [], sources: [], unreadPlugins: [] };

export function ok<T>([error, data]: Result<T>): T {
  if (error) throw error;
  return data;
}

export function sh(cwd: string, ...args: Array<string>): string {
  return execFileSync("git", ["-c", "user.name=T", "-c", "user.email=t@t", ...args], { cwd, encoding: "utf8" }).trim();
}

export function result(values: Partial<AgentResult> = {}): AgentEnd {
  const output = {
    changedFiles: [],
    criteria: [],
    findings: [],
    notes: "done",
    question: null,
    status: "done",
    ...values
  };
  return { kind: "result", output };
}

export function put(cwd: string, file: string, content: string): void {
  mkdirSync(path.dirname(path.join(cwd, file)), { recursive: true });
  writeFileSync(path.join(cwd, file), content);
}

export function writes(file: string, content: string, values?: Partial<AgentResult>): Work {
  return ({ cwd }) => {
    put(cwd, file, content);
    return result(values);
  };
}

export const approves: Work = () => result({ criteria: [{ criterion: 1, evidence: "app/a.txt", met: true }] });

function fakeAgents(): AgentRunner {
  return {
    missingPlugins: () => Promise.resolve(world.missing),
    async run(request): Promise<AgentOutcome> {
      const role = (/You are the (\w+)/.exec(request.instructions)?.[1] ?? "") as keyof typeof world.script;
      world.requests.push({ request, role });
      const works = world.script[role];
      const work = works.length > 1 ? works.shift() : works[0];
      const sessionId = request.resume?.sessionId ?? `session-${world.requests.length}`;
      request.onSession(sessionId);
      const end = (await work?.(request)) ?? result();
      const before = request.resume?.spent ?? NOTHING_SPENT;
      return { end, sessionId, spent: { ...before, costUsd: before.costUsd + 0.1, turns: before.turns + 1 } };
    },
    version: "test"
  };
}

function fakeGithub(): CodeHost {
  function pull(url: string): Result<PullRequest> {
    if (world.github.isDown) return [new ServiceError(ServiceErrorCode.UNAVAILABLE, "could not resolve host"), null];
    return [null, { ci: world.github.ci, headCommit: "", state: world.github.state, url }];
  }
  return {
    deleteBranch: () => Promise.resolve(),
    merge(_repository, _url, commit) {
      world.github.merged.push(commit);
      world.github.state = "merged";
      return Promise.resolve([null, true]);
    },
    openPullRequest({ body, title }) {
      world.github.opened.push(`${title}\n${body}`);
      return Promise.resolve(pull("https://github.com/acme/shop/pull/1"));
    },
    pullRequest: (url) => Promise.resolve(pull(url)),
    push(folder, commit, branch) {
      if (world.github.isDown)
        return Promise.resolve([new ServiceError(ServiceErrorCode.UNAVAILABLE, "offline"), null]);
      sh(folder, "push", "--quiet", "origin", `${commit}:refs/heads/${branch}`);
      return Promise.resolve([null, true]);
    }
  };
}

export function newEngine(): Engine {
  return createEngine({
    agents: fakeAgents(),
    catalog: () => CATALOG,
    claudeDir: path.join(world.tmp, "claude"),
    codeHost: fakeGithub(),
    dataDir: path.join(world.tmp, "data"),
    now: () => new Date(world.time),
    port: 4999,
    projects: world.projects,
    retryDelayMs: 1,
    runs: world.runs,
    tasks: world.tasks,
    team: world.team,
    transcriptsDir: world.storage.transcriptsDir,
    worktreesDir: world.storage.worktreesDir
  });
}

function addMember(role: MemberRole, name = role): void {
  const project = ok(world.projects.find(world.task.projectId));
  const input = {
    enabled: true,
    isDefault: role === MemberRole.DEVELOPER,
    overrides: { base: { kind: "none" as const, ref: "" }, description: `The ${name}.`, name, role },
    scope: { kind: "project" as const },
    templateId: null
  };
  ok(world.team.createMember(project, input, CATALOG));
}

export async function run(): Promise<string> {
  const { id } = ok(await world.engine.start(world.task.id));
  await world.engine.idle(id);
  return id;
}

export function details(id: string): RunDetails {
  return ok(world.engine.details(id));
}

export function walked(id: string): Array<string> {
  return details(id).steps.map((step) => `${step.kind}${step.round || ""}:${step.status}`);
}

export function taskState(): string | undefined {
  return ok(world.tasks.list()).find((item) => item.id === world.task.id)?.state;
}

export async function decide(id: string, kind: "approve" | "send-back" | "discard", reason = ""): Promise<void> {
  ok(await world.engine.decide(id, { kind, openedAt: new Date(world.time).toISOString(), reason }));
  await world.engine.idle(id);
}

/** Call once at the top of a test file. */
export function startWorld(): void {
  beforeEach(async () => {
    world.tmp = realpathSync(mkdtempSync(path.join(tmpdir(), "szumworks-engine-")));
    world.remote = path.join(world.tmp, "remote.git");
    world.repo = path.join(world.tmp, "shop");
    mkdirSync(path.join(world.repo, "app"), { recursive: true });
    sh(world.tmp, "init", "--quiet", "--bare", "-b", "main", world.remote);
    sh(world.repo, "init", "--quiet", "-b", "main");
    /** Publishing signs with the user's identity, which a CI machine does not have. */
    sh(world.repo, "config", "user.name", "T");
    sh(world.repo, "config", "user.email", "t@t");
    writeFileSync(path.join(world.repo, ".gitignore"), "deps\n");
    writeFileSync(path.join(world.repo, "check.sh"), "test -f deps && ! grep -rq BUG app\n");
    writeFileSync(path.join(world.repo, "app/a.txt"), "hello\n");
    sh(world.repo, "add", ".");
    sh(world.repo, "commit", "--quiet", "-m", "init");
    sh(world.repo, "remote", "add", "origin", world.remote);
    sh(world.repo, "push", "--quiet", "origin", "main");

    world.storage = ok(await openStorage(path.join(world.tmp, "data")));
    world.projects = createCatalogRepository(world.storage.database);
    world.tasks = createTaskRepository(world.storage.database);
    world.team = createTeamRepository(world.storage.database);
    world.time = Date.parse("2027-01-01T10:00:00Z");
    world.runs = createRunRepository(world.storage.database, () => new Date(world.time));
    const project = ok(
      world.projects.create(
        {
          enabled: true,
          env: { API_TOKEN: "s3cret-value" },
          gateCommands: ["sh check.sh"],
          lines: DEFAULT_LINES,
          mainBranch: "main",
          modules: [
            {
              dependsOn: [],
              gateCommands: [],
              implementer: null,
              name: "app",
              path: "app",
              profileId: "node",
              technology: ""
            }
          ],
          name: "Shop",
          path: world.repo,
          prepareCommand: "touch deps"
        },
        "https://github.com/acme/shop.git"
      )
    );
    world.task = ok(
      world.tasks.create({
        criteria: ["The greeting is polite"],
        description: "",
        line: "features",
        localOnly: false,
        modulePaths: ["app"],
        priority: "medium",
        projectId: project.id,
        state: "ready",
        title: "Polite greeting"
      })
    );
    addMember(MemberRole.DEVELOPER);
    addMember(MemberRole.TESTER);
    addMember(MemberRole.REVIEWER);
    world.requests = [];
    world.missing = [];
    world.script = {
      developer: [writes("app/a.txt", "good morning\n")],
      reviewer: [approves],
      tester: [() => result()]
    };
    world.github = { ci: CiState.PENDING, isDown: false, merged: [], opened: [], state: "open" };
    world.engine = newEngine();
  });

  afterEach(async () => {
    await world.engine.close();
    world.storage.close();
    rmSync(world.tmp, { force: true, recursive: true });
  });
}
