import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { DEFAULT_CONTAINER_SETTINGS } from "@szumworks/shared/constants/container";
import { DEFAULT_LINES } from "@szumworks/shared/constants/project";
import { type Result, ServiceError, ServiceErrorCode } from "@szumworks/shared/lib/service-error";
import type { AgentCatalog } from "@szumworks/shared/schemas/agent-catalog";
import type { AgentResult, RunDetails } from "@szumworks/shared/schemas/run";
import type { Task, TaskInput } from "@szumworks/shared/schemas/task";
import type { Member, Scope } from "@szumworks/shared/schemas/team";
import { ProjectStatus } from "@szumworks/shared/types/project";
import { CiState } from "@szumworks/shared/types/run";
import { TaskState } from "@szumworks/shared/types/task";
import { MemberRole } from "@szumworks/shared/types/team";
import { inputOf } from "@szumworks/shared/utils/task";
import { afterEach, beforeEach } from "vitest";
import {
  type AgentEnd,
  type AgentOutcome,
  type AgentRequest,
  type AgentRunner,
  NOTHING_SPENT
} from "#adapters/agent-runner";
import type { CodeHost, PullRequest } from "#adapters/code-host";
import { type AutonomyService, createAutonomy } from "#autonomy/autonomy";
import { createTaskRepository, type TaskRepository } from "#board/repository";
import { type CatalogRepository, createCatalogRepository } from "#catalog/repository";
import { type Containers, createContainers } from "#container/containers";
import type { Docker } from "#container/docker";
import { createDiscoveryRepository, type DiscoveryRepository } from "#discovery/repository";
import { createEngine, type Engine } from "#engine/engine";
import { createRunRepository, type RunRepository } from "#engine/repository";
import { createFlowRepository, type FlowRepository } from "#flows/repository";
import { createForeman, type Foreman } from "#foreman/foreman";
import { createRoutineRepository, type RoutineRepository } from "#foreman/repository";
import { createFactorySettings, type FactorySettings } from "#foreman/settings";
import type { Gh } from "#scheduler/github";
import { createSpecRepository, type SpecRepository } from "#specs/repository";
import { createOutcomes } from "#statistics/outcomes";
import { openStorage, type Storage } from "#system/storage";
import { createTeamRepository, type TeamRepository } from "#team/repository";
import { createWorkOrder, type WorkOrder } from "#work/order";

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
  script: Record<"architect" | "developer" | "qa" | "reporter" | "researcher" | "reviewer" | "tester", Array<Work>>;
  requests: Array<{ role: string; request: AgentRequest }>;
  missing: Array<string>;
  factory: FactorySettings;
  flows: FlowRepository;
  autonomy: AutonomyService;
  outcomes: ReturnType<typeof createOutcomes>;
  containers: Containers;
  /** The stand-in for Docker of a test, or none. */
  docker: Docker | null;
  discovery: DiscoveryRepository;
  routines: RoutineRepository;
  specs: SpecRepository;
  foreman: Foreman;
  order: WorkOrder;
  /**
   * Answers of `gh` by the path that was asked for, or by the beginning of the whole command when the name has a
   * space; anything else is not found. Text is answered as it is.
   */
  gh: Record<string, unknown>;
  github: {
    isDown: boolean;
    base: string;
    isClean: boolean;
    ci: CiState;
    state: PullRequest["state"];
    merged: Array<string>;
    opened: Array<string>;
    /** Checks of the main branch after a merge. */
    mainCi: CiState;
    /** What GitHub made of the merge; without one the pull request's own commit went in. */
    mergeCommit: string | null;
    /** The last commit of a pull request someone has pushed to. */
    edited: string | null;
    heads: Record<string, string>;
    /** Address of the pull request of each branch. */
    pulls: Record<string, string>;
  };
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

export const approves: Work = () =>
  result({ criteria: [{ criterion: 1, evidence: "app/a.txt", met: true, proofs: [] }] });

export function fakeAgents(): AgentRunner {
  return {
    missingPlugins: () => Promise.resolve(world.missing),
    async run(request): Promise<AgentOutcome> {
      const isReport = request.instructions.includes("You look after the project at regular intervals");
      const named = /You are the (\w+)/.exec(request.instructions)?.[1] ?? "";
      const role = (isReport ? "reporter" : named) as keyof typeof world.script;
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

export function fakeGithub(): CodeHost {
  function pull(url: string): Result<PullRequest> {
    if (world.github.isDown) return [new ServiceError(ServiceErrorCode.UNAVAILABLE, "could not resolve host"), null];
    const branch = Object.keys(world.github.pulls).find((name) => world.github.pulls[name] === url) ?? "";
    const headCommit = world.github.edited ?? world.github.heads[branch] ?? "";
    const { base, ci, isClean, state } = world.github;
    return [null, { base, ci, headCommit, isClean, state, url }];
  }
  return {
    commitCi: () => Promise.resolve([null, world.github.mainCi]),
    deleteBranch: () => Promise.resolve(),
    merge(_repository, _url, commit, mayMerge = () => true) {
      if (!mayMerge()) return Promise.resolve([new ServiceError(ServiceErrorCode.VALIDATION, "stopped"), null]);
      world.github.merged.push(commit);
      world.github.state = "merged";
      return Promise.resolve([null, true]);
    },
    merged(url) {
      const [error, answer] = pull(url);
      if (error) return Promise.resolve([error, null]);
      const mergeCommit = world.github.mergeCommit ?? answer.headCommit;
      return Promise.resolve([null, { headCommit: answer.headCommit, mergeCommit, mergedAt: new Date(world.time) }]);
    },
    openPullRequest({ body, branch, title }) {
      const { opened, pulls } = world.github;
      opened.push(`${title}\n${body}`);
      const known = pulls[branch];
      /** Another pull request is open, whatever happened to the one before it. */
      if (!known && Object.keys(pulls).length > 0) world.github.state = "open";
      const url = known ?? `https://github.com/acme/shop/pull/${Object.keys(pulls).length + 1}`;
      pulls[branch] = url;
      return Promise.resolve(pull(url));
    },
    pullRequest: (url) => Promise.resolve(pull(url)),
    push(folder, commit, branch) {
      if (world.github.isDown)
        return Promise.resolve([new ServiceError(ServiceErrorCode.UNAVAILABLE, "offline"), null]);
      sh(folder, "push", "--quiet", "origin", `${commit}:refs/heads/${branch}`);
      world.github.heads[branch] = commit;
      return Promise.resolve([null, true]);
    }
  };
}

/** An engine with its foreman, as after a start of the server. */
export function newEngine(): Engine {
  const codeHost = fakeGithub();
  const { database } = world.storage;
  function now(): Date {
    return new Date(world.time);
  }
  const { factory, projects, routines, runs, tasks, team } = world;
  world.autonomy = createAutonomy({
    codeHost,
    database,
    factory,
    gh: fakeGh,
    now,
    projects,
    refresh: (runIds) => world.outcomes.refresh(runIds),
    runs,
    tasks
  });
  world.outcomes = createOutcomes({ codeHost, database, now, onKnown: world.autonomy.learned, projects, runs });
  const engine = createEngine({
    agents: fakeAgents(),
    autonomy: world.autonomy,
    catalog: () => CATALOG,
    claudeDir: path.join(world.tmp, "claude"),
    codeHost,
    containers: world.containers,
    dataDir: path.join(world.tmp, "data"),
    discovery: world.discovery,
    factory: world.factory,
    flows: world.flows,
    gh: fakeGh,
    now: () => new Date(world.time),
    port: 4999,
    projects: world.projects,
    retryDelayMs: 1,
    routines: world.routines,
    runs: world.runs,
    specs: world.specs,
    tasks: world.tasks,
    team: world.team,
    transcriptsDir: world.storage.transcriptsDir,
    worktreesDir: world.storage.worktreesDir
  });
  world.foreman = createForeman({
    containers: world.containers,
    engine,
    factory,
    memberFits: team.fits,
    now,
    order: world.order,
    projects,
    routines,
    runs,
    tasks
  });
  return engine;
}

const fakeGh: Gh = (args) => {
  const command = args.join(" ");
  const name = Object.keys(world.gh).find((key) => key.includes(" ") && command.startsWith(key));
  const answer = world.gh[name ?? args[1] ?? ""];
  if (answer instanceof ServiceError) return Promise.resolve([answer, null]);
  return Promise.resolve(
    answer === undefined
      ? [new ServiceError(ServiceErrorCode.UNAVAILABLE, "gh: Not Found (HTTP 404)"), null]
      : [null, typeof answer === "string" ? answer : JSON.stringify(answer)]
  );
};

export function addMember(role: MemberRole, name: string = role, scope: Scope = { kind: "project" }): Member {
  const project = ok(world.projects.find(world.task.projectId));
  const input = {
    enabled: true,
    isDefault: role === MemberRole.DEVELOPER,
    overrides: { base: { kind: "none" as const, ref: "" }, description: `The ${name}.`, name, role },
    scope,
    templateId: null
  };
  return ok(world.team.createMember(project, input, CATALOG));
}

/** One more task that is ready to run. */
export function addTask(title: string, values: Partial<TaskInput> = {}): Task {
  const input = inputOf(world.task);
  return ok(world.tasks.create({ ...input, state: TaskState.READY, title, ...values }));
}

/** A green gate and both lines switched on, which the foreman asks for. */
export function openProject(id = world.task.projectId): void {
  const project = ok(world.projects.find(id));
  world.projects.setGateStatus(project, ProjectStatus.READY);
  const lines = { discovery: false, features: true, maintenance: true };
  ok(world.projects.serve(id, { enabled: true, lines }));
}

/** The same repository as another project, for the limits that count over all of them. */
export function addProject(name: string): string {
  const folder = path.join(world.tmp, name);
  sh(world.tmp, "clone", "--quiet", world.remote, folder);
  const { folderState, id: _, remoteUrl, status, ...input } = ok(world.projects.find(world.task.projectId));
  const { id } = ok(world.projects.create({ ...input, name, path: folder }, remoteUrl));
  for (const member of ok(world.team.team(ok(world.projects.find(world.task.projectId)), CATALOG))) {
    const { enabled, isDefault, overrides, scope, templateId } = member;
    ok(
      world.team.createMember(
        ok(world.projects.find(id)),
        { enabled, isDefault, overrides, scope, templateId },
        CATALOG
      )
    );
  }
  openProject(id);
  return id;
}

/** A plugin Claude Code would find, with one skill in it. */
export function addSkill(skill: string): void {
  const [plugin = "", name = ""] = skill.split(":");
  const root = path.join(world.tmp, "market");
  const file = path.join(world.tmp, "claude/plugins/known_marketplaces.json");
  const list = path.join(root, ".claude-plugin/marketplace.json");
  const known = existsSync(list) ? (JSON.parse(readFileSync(list, "utf8")) as { plugins: Array<unknown> }).plugins : [];
  put(path.dirname(file), path.basename(file), JSON.stringify({ market: { installLocation: root } }));
  put(
    root,
    ".claude-plugin/marketplace.json",
    JSON.stringify({ plugins: [...known, { name: plugin, source: `./${plugin}` }] })
  );
  put(root, `${plugin}/.claude-plugin/plugin.json`, JSON.stringify({ name: plugin, version: "1.0.0" }));
  put(root, `${plugin}/skills/${name}/SKILL.md`, `---\nname: ${name}\ndescription: d\n---\nDo it.`);
}

/** A session that lasts until the test lets it go. */
export function held(then: Work): { work: Work; release(): void } {
  const { promise, resolve } = Promise.withResolvers<void>();
  return {
    release: () => resolve(),
    work: async (request) => {
      const { signal } = request;
      if (!signal.aborted) await Promise.race([promise, new Promise((done) => signal.addEventListener("abort", done))]);
      return request.signal.aborted ? { kind: "stopped" } : then(request);
    }
  };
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
    world.time = Date.parse("2027-01-01T10:00:00Z");
    world.tasks = createTaskRepository(
      world.storage.database,
      () => new Date(world.time),
      () => world.order.forgetGone()
    );
    world.team = createTeamRepository(world.storage.database);
    world.runs = createRunRepository(world.storage.database, () => new Date(world.time));
    world.factory = createFactorySettings(world.storage.database);
    world.flows = createFlowRepository(world.storage.database, () => new Date(world.time));
    world.routines = createRoutineRepository(world.storage.database, {
      now: () => new Date(world.time),
      tasks: world.tasks
    });
    world.order = createWorkOrder(world.storage.database, { routines: world.routines, tasks: world.tasks });
    world.discovery = createDiscoveryRepository(world.storage.database, {
      closed: () => [path.join(world.tmp, "data")],
      now: () => new Date(world.time),
      projects: world.projects,
      routines: world.routines,
      tasks: world.tasks
    });
    world.docker = null;
    world.containers = createContainers({
      connect: () => (world.docker ? Promise.resolve(world.docker) : Promise.reject(new Error("No Docker in tests"))),
      database: world.storage.database,
      dataDir: path.join(world.tmp, "data"),
      emptyDir: world.tmp,
      now: () => new Date(world.time)
    });
    /** Tests run at any hour; the ones about the night switch it on. */
    ok(world.containers.configure({ ...DEFAULT_CONTAINER_SETTINGS, isEnabled: false }));
    world.specs = createSpecRepository(world.storage.database, () => new Date(world.time));
    world.gh = {};
    const project = ok(
      world.projects.create(
        {
          description: "",
          enabled: true,
          env: { API_TOKEN: "s3cret-value" },
          gateCommands: ["sh check.sh"],
          lines: DEFAULT_LINES,
          mainBranch: "main",
          modules: [
            {
              agents: {},
              dependsOn: [],
              gateCommands: [],
              name: "app",
              path: "app",
              technology: ""
            }
          ],
          name: "Shop",
          path: world.repo,
          prepareCommand: "touch deps",
          startCommand: "",
          startUrl: ""
        },
        "https://github.com/acme/shop.git"
      )
    );
    world.task = ok(
      world.tasks.create({
        criteria: ["The greeting is polite"],
        description: "",
        kind: "task",
        line: "features",
        localOnly: false,
        memberId: null,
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
      architect: [() => result()],
      developer: [writes("app/a.txt", "good morning\n")],
      qa: [() => result()],
      reporter: [() => result()],
      researcher: [() => result()],
      reviewer: [approves],
      tester: [() => result()]
    };
    world.github = {
      base: "main",
      ci: CiState.PENDING,
      edited: null,
      heads: {},
      isClean: true,
      isDown: false,
      mainCi: CiState.PASSED,
      mergeCommit: null,
      merged: [],
      opened: [],
      pulls: {},
      state: "open"
    };
    world.engine = newEngine();
  });

  afterEach(async () => {
    await world.engine.close();
    world.storage.close();
    rmSync(world.tmp, { force: true, recursive: true });
  });
}
