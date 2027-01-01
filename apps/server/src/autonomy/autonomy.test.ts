import { DEFAULT_REQUIRED } from "@szumworks/shared/constants/autonomy";
import { LinesSchema } from "@szumworks/shared/schemas/project";
import type { AutonomyCondition } from "@szumworks/shared/types/autonomy";
import { ProjectStatus } from "@szumworks/shared/types/project";
import { CiState, RunStatus } from "@szumworks/shared/types/run";
import { inputOf } from "@szumworks/shared/utils/task";
import { beforeEach, describe, expect, test } from "vitest";
import { autonomyRoutes } from "#autonomy/routes";
import { automaticMerges, autonomy as autonomyTable, runOutcomes, runs as runTable } from "#db/schema";
import { decide, details, newEngine, ok, openProject, put, result, sh, startWorld, world } from "#engine/test-world";
import { createSettingsStore } from "#system/settings-store";

startWorld();

const MINUTE = 60_000;
const REQUIRED = 3;
const RULES = "repos/acme/shop/rules/branches/main";

function projectId(): string {
  return world.task.projectId;
}

function files(version: string): { lock: string; manifest: string } {
  const devDependencies = { knip: `^${version}` };
  const knip = {
    dev: true,
    integrity: `sha512-${version}`,
    resolved: `https://registry.npmjs.org/knip/-/knip-${version}.tgz`,
    version
  };
  const packages = { "": { devDependencies, name: "shop" }, "node_modules/knip": knip };
  return {
    lock: JSON.stringify({ lockfileVersion: 3, name: "shop", packages }),
    manifest: JSON.stringify({ devDependencies, name: "shop" })
  };
}

function raise(folder: string, version: string): void {
  const { lock, manifest } = files(version);
  put(folder, "package.json", manifest);
  put(folder, "package-lock.json", lock);
}

/** Changes of the class that were merged before, each a minute after the one before it. */
function seed(count: number, values: { isAutomatic?: boolean; isEdited?: boolean | null; reverted?: boolean } = {}) {
  const { isAutomatic = false, isEdited = false, reverted = false } = values;
  return Array.from({ length: count }, () => {
    world.time += MINUTE;
    const at = new Date(world.time);
    const { id } = world.runs.create({
      baseCommit: "a",
      baseRef: "main",
      configVersionId: world.runs.saveConfig({ members: [], plugins: [], prompts: "", sdk: "" }),
      flow: "dev-tools",
      flowPlan: null,
      modulePath: null,
      modulePaths: [],
      projectId: projectId(),
      projectName: "Shop",
      status: RunStatus.RUNNING,
      task: { ...inputOf(world.task), parentId: null, parts: [] },
      taskId: crypto.randomUUID()
    });
    world.runs.addDecision(id, { isAutomatic, kind: "approve", reason: "", reviewMs: 1, stepId: null, waitingMs: 1 });
    world.runs.saveOutcome(id, { isEdited, revertedAt: reverted ? at : null });
    world.runs.update(id, { finishedAt: at, isToolPatch: true, status: RunStatus.MERGED });
    return id;
  });
}

async function turnOn(required = REQUIRED): Promise<void> {
  ok(world.autonomy.switchTo(true));
  ok(await world.autonomy.configure(projectId(), { isEnabled: true, required }));
}

function protect(checks: Array<string> = ["ci"]): void {
  const parameters = { required_status_checks: checks.map((context) => ({ context })) };
  world.gh[RULES] = [{ parameters, type: "required_status_checks" }];
}

/** A routine that raises a tool by a patch, up to where it waits for a decision. */
async function raised(version = "6.1.4"): Promise<string> {
  world.script.developer = [
    ({ cwd }) => {
      raise(cwd, version);
      return result();
    }
  ];
  const { id } = ok(await world.foreman.runNow(projectId(), "dev-tools"));
  await world.engine.idle(id);
  return id;
}

/** One look of the clock, with everything it sets in motion. */
async function tick(id: string): Promise<void> {
  world.time += 11 * MINUTE;
  await world.engine.tick();
  await world.engine.idle(id);
}

async function met(): Promise<Record<AutonomyCondition, boolean>> {
  const { conditions } = ok(await world.autonomy.state()).projects[0] ?? { conditions: [] };
  return Object.fromEntries(conditions.map(({ condition, isMet }) => [condition, isMet])) as never;
}

function level() {
  return world.storage.database.orm.select().from(autonomyTable).get();
}

beforeEach(() => {
  raise(world.repo, "6.1.0");
  sh(world.repo, "add", ".");
  sh(world.repo, "commit", "--quiet", "-m", "tools");
  sh(world.repo, "push", "--quiet", "origin", "main");
  openProject();
  ok(world.foreman.switchTo(true));
  ok(world.tasks.update(world.task.id, { ...inputOf(world.task), state: "idea" }));
  world.script.reviewer = [
    () => result({ criteria: [1, 2, 3].map((criterion) => ({ criterion, evidence: "lock", met: true, proofs: [] })) })
  ];
  world.github.ci = CiState.PASSED;
  protect();
});

test("it is off everywhere until the user turns it on, and a broken record is off too", async () => {
  const state = ok(await world.autonomy.state());
  expect(state).toMatchObject({ isAllowed: false, merges: [] });
  expect(state.projects).toMatchObject([{ isEnabled: false, lowered: null, required: DEFAULT_REQUIRED }]);
  expect(level()).toBeUndefined();
  createSettingsStore(world.storage.database).write("automatic-merging", { isAllowed: "yes" });
  expect(ok(await world.autonomy.state()).isAllowed).toBe(false);
});

test("no line can be given level 2", () => {
  const line = { enabled: true, level: 1 };
  for (const name of ["maintenance", "features", "discovery"]) {
    const lines = { discovery: line, features: line, maintenance: line, [name]: { enabled: true, level: 2 } };
    expect(LinesSchema.safeParse(lines).success).toBe(false);
  }
});

describe("turning it on", () => {
  test("works when every condition is met", async () => {
    seed(REQUIRED);
    expect(Object.values(await met()).filter(Boolean)).toHaveLength(4);
    await turnOn();
    expect(level()).toMatchObject({ isEnabled: true, required: REQUIRED });
  });

  test.each<[AutonomyCondition, () => void]>([
    ["protection", () => protect([])],
    ["protection", () => delete world.gh[RULES]],
    ["main-ci", () => (world.github.mainCi = CiState.NONE)],
    ["main-ci", () => (world.github.mainCi = CiState.PENDING)],
    ["main-ci", () => (world.github.mainCi = CiState.FAILED)],
    ["gate", () => world.projects.setGateStatus(ok(world.projects.find(projectId())), ProjectStatus.NEEDS_FIX)]
  ])("is refused while %s alone is not met", async (condition, breakIt) => {
    seed(DEFAULT_REQUIRED);
    breakIt();
    const states = await met();
    expect(states[condition]).toBe(false);
    expect(Object.values(states).filter((isMet) => !isMet)).toHaveLength(1);
    const input = { isEnabled: true, required: DEFAULT_REQUIRED };
    expect((await world.autonomy.configure(projectId(), input))[0]?.code).toBe("validation");
    expect(level()?.isEnabled ?? false).toBe(false);
  });

  test.each<[string, () => void]>([
    ["too few", () => seed(REQUIRED - 1)],
    ["one sent back by hand", () => [seed(REQUIRED - 1), seed(1, { isEdited: true })]],
    ["one nobody knows enough about", () => [seed(1, { isEdited: null }), seed(REQUIRED - 1)]],
    ["one reverted", () => [seed(2), seed(1, { reverted: true }), seed(REQUIRED - 1)]],
    ["merges of the factory itself", () => [seed(REQUIRED - 1), seed(REQUIRED, { isAutomatic: true })]]
  ])("is refused with %s in the row", async (_, prepare) => {
    prepare();
    const input = { isEnabled: true, required: REQUIRED };
    expect((await world.autonomy.configure(projectId(), input))[0]?.code).toBe("validation");
  });

  test("the route refuses a number of changes that means nothing", async () => {
    const app = autonomyRoutes({ autonomy: world.autonomy });
    const body = JSON.stringify({ isEnabled: true, required: 0 });
    const answer = await app.request(`/api/autonomy/projects/${projectId()}`, { body, method: "PUT" });
    expect(answer.status).toBe(422);
  });
});

test("approves and merges a patch of a tool, and keeps what it was decided on", async () => {
  seed(REQUIRED);
  await turnOn();
  const id = await raised();
  expect(details(id).run).toMatchObject({ isToolPatch: true, status: "waiting-decision" });
  await tick(id);
  expect(details(id).run.status).toBe("published");
  await tick(id);

  const { decisions, run } = details(id);
  expect(run.status).toBe("merged");
  expect(decisions.map(({ isAutomatic, kind }) => [kind, isAutomatic])).toEqual([
    ["approve", true],
    ["merge", true]
  ]);
  const [merge] = ok(await world.autonomy.state()).merges;
  expect(merge).toMatchObject({
    facts: {
      approvals: REQUIRED,
      ci: "passed",
      commit: world.github.merged[0],
      files: ["package-lock.json", "package.json"],
      packages: [{ from: "6.1.0", name: "knip", to: "6.1.4" }],
      protection: "ci"
    },
    runId: id
  });
});

test("without level 2 the same change waits for the user", async () => {
  seed(REQUIRED);
  const id = await raised();
  await tick(id);
  expect(details(id).run.status).toBe("waiting-decision");
  await decide(id, "approve");
  await tick(id);
  expect(details(id).run.status).toBe("published");
  expect(world.github.merged).toEqual([]);
});

test("the user's own approval leaves the merge to the user as well", async () => {
  seed(REQUIRED);
  await turnOn();
  const id = await raised();
  await decide(id, "approve");
  await tick(id);
  expect(details(id).run.status).toBe("published");
});

test("a minor version waits for the user", async () => {
  seed(REQUIRED);
  await turnOn();
  const id = await raised("6.2.0");
  expect(details(id).run.isToolPatch).toBe(false);
  await tick(id);
  expect(details(id).run.status).toBe("waiting-decision");
});

describe("right before the merge", () => {
  async function approved(): Promise<string> {
    seed(REQUIRED);
    await turnOn();
    const id = await raised();
    await tick(id);
    expect(details(id).run.status).toBe("published");
    return id;
  }

  test.each<[string, (id: string) => unknown]>([
    ["the switch over all projects", () => ok(world.autonomy.switchTo(false))],
    ["the project's own switch", () => world.autonomy.configure(projectId(), { isEnabled: false, required: REQUIRED })],
    ["the factory's switch", () => ok(world.foreman.switchTo(false))],
    ["CI that has no checks", () => (world.github.ci = CiState.NONE)],
    ["CI that is red", () => (world.github.ci = CiState.FAILED)],
    ["CI that is not finished", () => (world.github.ci = CiState.PENDING)],
    ["a check GitHub still misses", () => (world.github.isClean = false)],
    ["a commit pushed after the check", () => (world.github.edited = "f".repeat(40))],
    ["another target branch", () => (world.github.base = "release")],
    ["a main branch no longer protected", () => protect([])],
    ["protection that cannot be read", () => delete world.gh[RULES]],
    ["a main branch that is red", () => (world.github.mainCi = CiState.FAILED)],
    [
      "a gate that has turned red",
      () => world.projects.setGateStatus(ok(world.projects.find(projectId())), ProjectStatus.NEEDS_FIX)
    ],
    ["an approval found out to be a mistake", () => seed(1, { reverted: true })],
    [
      "a gate that was green on another commit",
      (id) => {
        const gate = world.runs.steps(id).find(({ kind }) => kind === "gate");
        world.runs.updateStep(gate?.id ?? "", { endCommit: "e".repeat(40) });
      }
    ],
    [
      "nobody's judgement",
      (id) => {
        const review = world.runs.steps(id).find(({ kind }) => kind === "review");
        world.runs.updateStep(review?.id ?? "", { result: null });
      }
    ],
    [
      "a main branch that has moved",
      () => {
        put(world.repo, "app/other.txt", "x");
        sh(world.repo, "add", ".");
        sh(world.repo, "commit", "--quiet", "-m", "other");
        sh(world.repo, "push", "--quiet", "origin", "HEAD:main");
      }
    ]
  ])("%s stops it", async (_, breakIt) => {
    const id = await approved();
    await breakIt(id);
    await tick(id);
    expect(world.github.merged).toEqual([]);
    expect(details(id).run.status).toBe("published");
  });

  test("the switch is heard until the very last moment", async () => {
    const id = await approved();
    const { judge } = world.autonomy;
    world.autonomy.judge = async (...args) => {
      const judgement = await judge(...args);
      ok(world.autonomy.switchTo(false));
      return judgement;
    };
    await tick(id);
    expect(world.github.merged).toEqual([]);
    expect(world.storage.database.orm.select().from(automaticMerges).all()).toEqual([]);
  });

  test("a stop of the server between the merge and its record loses nothing", async () => {
    const id = await approved();
    const { run } = details(id);
    const judgement = await world.autonomy.judge(world.runs.find(id) as never, {
      base: "main",
      ci: "passed",
      headCommit: run ? (world.runs.find(id)?.publishedCommit ?? "") : "",
      isClean: true,
      state: "open",
      url: ""
    });
    if (!("facts" in judgement)) throw new Error(judgement.missing ?? "");
    world.autonomy.asked(world.runs.find(id) as never, judgement.facts);
    world.github.state = "merged";
    await world.engine.close();
    world.engine = newEngine();
    await tick(id);
    expect(details(id).run.status).toBe("merged");
    expect(ok(await world.autonomy.state()).merges).toMatchObject([{ runId: id }]);
  });
});

describe("after a merge that turned out badly", () => {
  async function mergedAlone(): Promise<string> {
    seed(REQUIRED);
    await turnOn();
    const id = await raised();
    await tick(id);
    await tick(id);
    expect(details(id).run.status).toBe("merged");
    return id;
  }

  function cards() {
    return ok(world.tasks.list()).filter(({ priority, state }) => priority === "high" && state === "idea");
  }

  test("a red main branch takes the level away, with one card that says why", async () => {
    const id = await mergedAlone();
    world.github.mainCi = CiState.FAILED;
    await world.outcomes.tick();
    await world.outcomes.tick();
    expect(level()).toMatchObject({ isEnabled: false, loweredReason: "ci-red", loweredRunId: id });
    expect(cards()).toHaveLength(1);
    expect(cards()[0]?.description).toContain("knip: 6.1.0 → 6.1.4");

    world.github.mainCi = CiState.PASSED;
    const input = { isEnabled: true, required: REQUIRED };
    expect((await world.autonomy.configure(projectId(), input))[0]?.code).toBe("validation");
    seed(REQUIRED);
    ok(await world.autonomy.configure(projectId(), input));
  });

  test("a revert does, also when the user says so", async () => {
    const id = await mergedAlone();
    ok(world.outcomes.mark(id, { bugNote: "", hasBug: false, isReverted: true }));
    expect(level()).toMatchObject({ isEnabled: false, loweredReason: "reverted" });
    expect(cards()).toHaveLength(1);
  });

  test("the next one waits until the last one is known to be good", async () => {
    await mergedAlone();
    world.github.mainCi = CiState.PENDING;
    expect((await met()).previous).toBe(false);
  });

  test("a revert of a merge the user made lowers nothing", async () => {
    const [id = ""] = seed(1);
    ok(world.outcomes.mark(id, { bugNote: "", hasBug: false, isReverted: true }));
    expect(level()).toBeUndefined();
    expect(cards()).toEqual([]);
  });
});

test("a project that is deleted takes its level with it", async () => {
  seed(REQUIRED);
  await turnOn();
  const { orm } = world.storage.database;
  orm.delete(runOutcomes).run();
  orm.delete(runTable).run();
  ok(world.projects.remove(projectId()));
  expect(level()).toBeUndefined();
});
