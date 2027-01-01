import { randomUUID } from "node:crypto";
import type { AgentResult, ConfigVersion } from "@szumworks/shared/schemas/run";
import type { Mean, Share, Statistics, StatisticsFilter } from "@szumworks/shared/schemas/statistics";
import { RunFlow, RunStepKind } from "@szumworks/shared/types/flow";
import { CiState, DecisionKind, RunStatus } from "@szumworks/shared/types/run";
import { expect, test } from "vitest";
import { reviewNotes, runDecisions, runSteps, runs } from "#db/schema";
import { mergeRun, prepare, start, useMonorepo } from "#engine/feature-world";
import { decide, details, fakeGithub, ok, put, run, sh, startWorld, world, writes } from "#engine/test-world";
import { loadFacts } from "#statistics/facts";
import { statisticsOf } from "#statistics/measures";
import { commonNotes, memberStatisticsOf } from "#statistics/member";
import { createOutcomes } from "#statistics/outcomes";
import { statisticsRoutes } from "#statistics/routes";

startWorld();

type RunRow = typeof runs.$inferInsert;
type StepRow = typeof runSteps.$inferInsert;

const DONE: AgentResult = {
  changedFiles: [],
  criteria: [],
  findings: [],
  notes: "",
  question: null,
  status: "done"
};

const MINUTE = 60_000;

let clock = Date.parse("2026-12-01T00:00:00Z");

function config(model: "haiku" | "opus" | "sonnet" = "sonnet", sdk = "1"): string {
  const content: ConfigVersion = {
    members: [
      {
        basePrompt: "",
        description: "",
        limits: { maxCostUsd: 1, maxTurns: 1, timeoutMinutes: 1 },
        memberId: "dev",
        model,
        name: "Dev",
        permissions: [],
        role: "developer",
        version: 1
      }
    ],
    plugins: [],
    prompts: "p",
    sdk
  };
  return world.runs.saveConfig(content);
}

type StepValues = Partial<StepRow> & { kind: StepRow["kind"] };

/** Writes a run with its steps as the engine would have left it. */
function record(values: Partial<RunRow> & { line?: "features" | "maintenance" }, steps: Array<StepValues>): string {
  const { orm } = world.storage.database;
  const { line = "features", ...row } = values;
  const id = row.id ?? randomUUID();
  clock += MINUTE;
  const at = new Date(clock);
  orm
    .insert(runs)
    .values({
      baseCommit: "b",
      baseRef: "main",
      branch: "x",
      configVersionId: config(),
      createdAt: at,
      finishedAt: at,
      flow: RunFlow.TASK,
      headCommit: "h",
      id,
      modulePath: "app",
      projectId: "p1",
      projectName: "Shop",
      prUrl: null,
      status: RunStatus.MERGED,
      task: {
        criteria: [],
        description: "",
        kind: "task",
        line,
        localOnly: false,
        memberId: null,
        parentId: null,
        parts: [],
        title: id
      },
      taskId: id,
      updatedAt: at,
      ...row
    })
    .run();
  for (const [index, step] of steps.entries()) {
    orm
      .insert(runSteps)
      .values({
        attempt: 1,
        changedFiles: [],
        durationMs: MINUTE,
        finishedAt: at,
        id: `${id}-${index + 1}`,
        position: index + 1,
        revertedFiles: [],
        round: 0,
        runId: id,
        startCommit: "b",
        startedAt: at,
        status: "passed",
        ...step
      })
      .run();
  }
  return id;
}

const DEV = { memberId: "dev", memberName: "Dev", memberVersion: 1, model: "sonnet" } as const;
const REVIEWER = { memberId: "rev", memberName: "Rev", memberVersion: 1, model: "opus" } as const;

function build(values: Partial<StepRow> = {}): StepValues {
  return { ...DEV, costUsd: 1, kind: RunStepKind.BUILD, ...values };
}
function fixes(round: number): StepValues {
  return { ...DEV, costUsd: 0.5, kind: RunStepKind.FIXES, round };
}
function review(round = 0, values: Partial<StepRow> = {}): StepValues {
  return { ...REVIEWER, costUsd: 0.5, kind: RunStepKind.REVIEW, result: DONE, round, ...values };
}
function decision(round = 0): StepValues {
  return { kind: RunStepKind.DECISION, round };
}

/** `position` is the step the user decided about. */
function decided(runId: string, kind: DecisionKind, position: number | null, reviewMs = 0, waitingMs = 0): void {
  world.storage.database.orm
    .insert(runDecisions)
    .values({
      at: new Date(clock),
      kind,
      reason: "",
      reviewMs,
      runId,
      stepId: position === null ? null : `${runId}-${position}`,
      waitingMs
    })
    .run();
}

function noted(runId: string, position: number, text: string, file: string | null = null): void {
  world.storage.database.orm
    .insert(reviewNotes)
    .values({ file, runId, severity: "blocking", stepId: `${runId}-${position}`, text })
    .run();
}

function measure(filter: StatisticsFilter = {}): Statistics {
  return statisticsOf(loadFacts(world.storage.database), filter, new Date(clock));
}

/** Merged at once, as it was first shown. */
function clean(values: Parameters<typeof record>[0] = {}): string {
  const id = record(values, [build(), review(), decision()]);
  decided(id, DecisionKind.APPROVE, 3, 2 * MINUTE, 10 * MINUTE);
  world.runs.saveOutcome(id, { isEdited: false });
  return id;
}

/** Sent back once by the user after the reviewer had let it through, then merged. */
function repaired(values: Parameters<typeof record>[0] = {}): string {
  const id = record(values, [build(), review(), decision(), fixes(1), review(1), decision(1)]);
  decided(id, DecisionKind.SEND_BACK, 3, 4 * MINUTE, 20 * MINUTE);
  decided(id, DecisionKind.APPROVE, 6, 2 * MINUTE, 10 * MINUTE);
  world.runs.saveOutcome(id, { isEdited: false });
  return id;
}

function blocked(values: Parameters<typeof record>[0] = {}): string {
  const failure = { code: "turn-limit", detail: "" } as const;
  return record({ status: RunStatus.BLOCKED, ...values }, [build({ failure, status: "failed" })]);
}

/** Every list of runs in an answer, wherever it is. */
function listsIn(value: unknown): Array<Array<string>> {
  if (Array.isArray(value)) return value.flatMap(listsIn);
  if (typeof value !== "object" || value === null) return [];
  return Object.entries(value).flatMap(([key, item]) =>
    (key === "runs" || key === "hits") && Array.isArray(item) ? [item as Array<string>] : listsIn(item)
  );
}

test("an empty history gives no numbers and no error", () => {
  const empty = measure();
  expect(empty).toMatchObject({ attention: [], configs: [], fixes: [], flows: [], quality: [], runs: {}, total: 0 });
  expect(memberStatisticsOf(loadFacts(world.storage.database), "dev")).toEqual({ recent: [], runs: {}, versions: [] });
});

test("the cost of an approved change carries the runs that led to nothing", () => {
  const merged = [clean(), repaired()];
  const failed = blocked();
  const discarded = record({ status: RunStatus.DISCARDED }, [build({ durationMs: 3 * MINUTE })]);
  record({ status: RunStatus.RUNNING }, [build({ costUsd: 100 })]);

  const [flow] = measure().flows;
  expect(flow?.approved).toEqual({ hits: merged, runs: [...merged, failed, discarded] });
  /** 1.5 + 2.5 + 1 + 1, divided by the two that were approved. */
  expect(flow?.costUsd.value).toBe(3);
  /** Two and four minutes of work, one and three more for nothing. The user's own time is not work. */
  expect(flow?.durationMs.value).toBe(5 * MINUTE);
});

test("with nothing approved there is no cost of an approved change", () => {
  const failed = blocked();
  expect(measure().flows).toMatchObject([
    { approved: { hits: [], runs: [failed] }, costUsd: { runs: [failed], value: null } }
  ]);
});

test("a feature is its plan and its slices, which are not counted again among changes in modules", () => {
  const research = { costUsd: 0.5, kind: RunStepKind.RESEARCH } as const;
  const feature = record({ flow: RunFlow.FEATURE, modulePath: null, status: RunStatus.PLANNED }, [
    { ...research, durationMs: 2 * MINUTE, part: "a" },
    { ...research, durationMs: 5 * MINUTE, part: "b" },
    { costUsd: 1, kind: RunStepKind.PLAN }
  ]);
  const task = { description: "", line: "features", localOnly: false, memberId: null, parentId: "f" } as const;
  function slice(title: string) {
    return { ...task, criteria: [], kind: "slice" as const, parts: [], title };
  }
  const values = { flow: RunFlow.MODULES, modulePath: null, modulePaths: ["app"] };
  const first = clean({ ...values, task: slice("one") });
  const second = clean({ ...values, task: slice("two") });
  const other = clean({ ...values });

  const { flows } = measure();
  expect(flows.find(({ flow }) => flow === RunFlow.FEATURE)).toMatchObject({
    approved: { hits: [first, second], runs: [first, second] },
    /** 2 for the plan and 1.5 for each slice, divided by two changes. */
    costUsd: { runs: [feature, first, second], value: 2.5 },
    /** The research takes as long as its slower part. */
    durationMs: { value: (5 + 1 + 2 + 2) * 0.5 * MINUTE }
  });
  expect(flows.find(({ flow }) => flow === RunFlow.MODULES)?.approved.runs).toEqual([other]);
});

test("rounds and notes go to whoever wrote the change, by model", () => {
  const first = clean();
  const second = repaired();
  noted(second, 2, "No test", "app/a.txt");
  noted(second, 2, "Wrong name");
  const third = record({}, [build({ model: "haiku" }), review(), decision()]);

  const { fixes: rows } = measure();
  expect(rows).toMatchObject([
    {
      fixed: { hits: [second], runs: [first, second] },
      memberId: "dev",
      model: "sonnet",
      notes: { value: 1 },
      rounds: { value: 0.5 }
    },
    { fixed: { hits: [], runs: [third] }, model: "haiku", notes: { value: 0 }, rounds: { value: 0 } }
  ]);
});

test("a note about a module belongs to its developer and not to the other one", () => {
  const id = record({ flow: RunFlow.MODULES, modulePath: null, modulePaths: ["api", "web"] }, [
    build({ modulePath: "api" }),
    build({ memberId: "other", memberName: "Other", modulePath: "web" }),
    review()
  ]);
  noted(id, 3, "Slow query", "api/db.ts");
  noted(id, 3, "No focus", "web/page.tsx");
  noted(id, 3, "Broken link", "web/nav.tsx");
  const notes = Object.fromEntries(measure().fixes.map((row) => [row.memberId, row.notes.value]));
  expect(notes).toEqual({ dev: 1, other: 2 });
});

test("says where work stops and why, with the stops the user made", () => {
  const first = blocked();
  const second = blocked();
  const retried = record({}, [build({ failure: { code: "turn-limit", detail: "" }, status: "failed" }), build()]);
  const stopped = record({ status: RunStatus.STOPPED }, [build(), review(0, { status: "interrupted" })]);
  expect(measure().stops).toEqual([
    { kind: "build", reason: "turn-limit", runs: [first, second, retried] },
    { kind: "review", reason: "stopped", runs: [stopped] }
  ]);
});

test("compares the runs before a change of configuration with the ones after it", () => {
  const before = [repaired(), repaired()];
  const opus = config("opus");
  const after = [clean({ configVersionId: opus }), clean({ configVersionId: opus })];
  /** Someone else's project has no part in it. */
  clean({ configVersionId: opus, projectId: "p2", projectName: "Bank" });

  expect(measure().configs).toMatchObject([
    {
      after: { costUsd: { value: 1.5 }, rounds: { runs: after, value: 0 }, withoutFixes: { hits: after } },
      before: { costUsd: { value: 2.5 }, rounds: { runs: before, value: 1 }, withoutFixes: { hits: [] } },
      changes: [{ from: "sonnet", name: "Dev", part: "model", to: "opus" }],
      configVersionId: opus,
      projectName: "Shop"
    }
  ]);
});

test("a reviewer is overruled when the user sends back or drops what it let through", () => {
  const agreed = clean();
  const sentBack = repaired();
  const dropped = record({ status: RunStatus.DISCARDED }, [build(), review(), decision()]);
  decided(dropped, DecisionKind.DISCARD, 3);
  const closed = record({ status: RunStatus.CLOSED }, [build(), review(), decision()]);
  decided(closed, DecisionKind.APPROVE, 3);
  /** The reviewer had objected itself, so the user agreed with it. */
  const objected = record({ status: RunStatus.DISCARDED }, [build(), review(0, { status: "failed" }), decision()]);
  decided(objected, DecisionKind.DISCARD, 3);
  /** Never shown to the user: it got stuck after the review. */
  const stuck = record({ status: RunStatus.DISCARDED }, [build(), review(), build({ status: "failed" })]);
  decided(stuck, DecisionKind.DISCARD, 3);

  expect(measure().reviewers).toEqual([
    {
      memberId: "rev",
      model: "opus",
      name: "Rev",
      overruled: { hits: [sentBack, dropped, closed], runs: [agreed, sentBack, dropped, closed] }
    }
  ]);
});

test("approved without fixes means merged exactly as it was first shown", () => {
  const good = clean();
  const back = repaired();
  /** After publishing counts as well: CI or the user has found something. */
  const late = record({}, [build(), review(), decision(), { kind: RunStepKind.PUBLISH }, fixes(1), decision(1)]);
  decided(late, DecisionKind.APPROVE, 3);
  decided(late, DecisionKind.SEND_BACK, 4);
  decided(late, DecisionKind.APPROVE, 6);
  world.runs.saveOutcome(late, { isEdited: false });
  const objection = record({}, [build(), review(0, { status: "failed" }), decision()]);
  decided(objection, DecisionKind.APPROVE, 3);
  world.runs.saveOutcome(objection, { isEdited: false });
  const edited = clean();
  world.runs.saveOutcome(edited, { isEdited: true });
  const dropped = record({ status: RunStatus.DISCARDED }, [build(), review(), decision()]);
  decided(dropped, DecisionKind.DISCARD, 3);
  /** Left out: nobody has asked GitHub about it, or the user never saw it. */
  const unknown = record({}, [build(), review(), decision()]);
  decided(unknown, DecisionKind.APPROVE, 3);
  blocked();

  const [place] = measure().attention;
  expect(place?.withoutFixes).toEqual({ hits: [good], runs: [good, back, late, objection, edited, dropped] });
});

test("keeps trust apart by project and by class of change", () => {
  const feature = clean();
  const maintenance = clean({ line: "maintenance" });
  const update = clean({ flow: RunFlow.DEPENDENCIES, line: "maintenance" });
  const other = clean({ projectId: "p2", projectName: "Bank" });
  const rows = measure().attention.map(({ changeClass, projectName, withoutFixes }) => [
    projectName,
    changeClass,
    withoutFixes.hits
  ]);
  expect(rows).toEqual([
    ["Bank", "features", [other]],
    ["Shop", "dependencies", [update]],
    ["Shop", "features", [feature]],
    ["Shop", "maintenance", [maintenance]]
  ]);
});

test("attention is the time of all decisions of a run", () => {
  clean();
  repaired();
  const [row] = measure().attention;
  expect(row?.reviewMs.value).toBe(4 * MINUTE);
  expect(row?.waitingMs.value).toBe(20 * MINUTE);
});

test("quality counts what happened after the merge, out of what is known", () => {
  const good = clean();
  const red = clean();
  const reverted = clean();
  const buggy = clean();
  blocked();
  world.runs.saveOutcome(good, { ci: CiState.PASSED });
  world.runs.saveOutcome(red, { ci: CiState.FAILED });
  world.runs.saveOutcome(reverted, { revertedAt: new Date(clock) });
  world.runs.saveOutcome(buggy, { bugAt: new Date(clock), bugNote: "b" });
  const all = [good, red, reverted, buggy];
  expect(measure().quality).toMatchObject([
    {
      bugs: { hits: [buggy], runs: all },
      ciFailed: { hits: [red], runs: [good, red] },
      reverted: { hits: [reverted], runs: all }
    }
  ]);
});

test("every number names runs that are in the answer, and a share never more than its whole", () => {
  clean();
  repaired();
  blocked();
  clean({ configVersionId: config("haiku") });
  const answer = measure();
  const lists = listsIn({ ...answer, runs: undefined });
  expect(lists.length).toBeGreaterThan(20);
  for (const list of lists) {
    expect(new Set(list).size).toBe(list.length);
    for (const id of list) expect(answer.runs).toHaveProperty(id);
  }
  function sharesIn(value: unknown): Array<Share | Mean> {
    if (Array.isArray(value)) return value.flatMap(sharesIn);
    if (typeof value !== "object" || value === null) return [];
    return "hits" in value ? [value as Share] : Object.values(value).flatMap(sharesIn);
  }
  for (const share of sharesIn(answer) as Array<Share>) {
    expect(share.runs).toEqual(expect.arrayContaining(share.hits));
  }
});

test("filters by everything there is, and offers what the other filters would hide", () => {
  const shop = clean();
  const bank = clean({ modulePath: "core", projectId: "p2", projectName: "Bank" });
  const line = clean({ line: "maintenance" });
  const haiku = record({ configVersionId: config("haiku") }, [build({ memberId: "other", model: "haiku" })]);
  const old = clean({ createdAt: new Date(clock - 40 * 24 * 60 * MINUTE) });

  function idsFor(filter: StatisticsFilter): Set<string> {
    return new Set(Object.keys(measure(filter).runs));
  }
  expect(idsFor({ projectId: "p2" })).toEqual(new Set([bank]));
  expect(idsFor({ modulePath: "core" })).toEqual(new Set([bank]));
  expect(idsFor({ line: "maintenance" })).toEqual(new Set([line]));
  expect(idsFor({ flow: RunFlow.FEATURE })).toEqual(new Set([]));
  expect(idsFor({ model: "haiku" })).toEqual(new Set([haiku]));
  expect(idsFor({ memberId: "other" })).toEqual(new Set([haiku]));
  expect(idsFor({ configVersionId: config("haiku") })).toEqual(new Set([haiku]));
  expect(idsFor({ days: 30 })).toEqual(new Set([shop, bank, line, haiku]));
  expect(idsFor({})).toContain(old);
  expect(measure({ projectId: "p2" }).options.projects.map(({ label }) => label)).toEqual(["Bank", "Shop"]);
});

test("a member's card splits its work by version, with the notes that keep coming back", () => {
  const first = repaired();
  noted(first, 2, "There is no test for the empty cart");
  const second = repaired();
  noted(second, 2, "No test covers an empty cart here");
  noted(second, 2, "The name says nothing");
  const third = record({}, [build({ memberVersion: 2 }), review(), decision()]);

  const card = memberStatisticsOf(loadFacts(world.storage.database), "dev");
  expect(card.recent).toEqual([third, second, first]);
  expect(card.versions).toMatchObject([
    { costUsd: { value: 1 }, notes: [], runs: [third], version: 2 },
    {
      approved: { hits: [first, second] },
      /** Its own sessions, without the reviewer's. */
      costUsd: { value: 1.5 },
      notes: [{ runs: [second, first] }, { runs: [second], text: "The name says nothing" }],
      runs: [first, second],
      version: 1
    }
  ]);
});

test("a remark in other words stays apart", () => {
  const notes = [
    { runId: "a", text: "Missing keyboard focus" },
    { runId: "b", text: "Query without an index" }
  ];
  expect(commonNotes(notes)).toHaveLength(2);
});

function watch() {
  const { projects, runs: repository, storage } = world;
  return createOutcomes({
    codeHost: fakeGithub(),
    database: storage.database,
    now: () => new Date(world.time),
    projects,
    runs: repository
  });
}

async function mergedRun(): Promise<string> {
  const id = await run();
  await decide(id, "approve");
  await mergeRun(id);
  return id;
}

test("records what became of a merge: checks of the main branch and a revert by git", async () => {
  world.github.mainCi = CiState.FAILED;
  const id = await mergedRun();
  expect(details(id).outcome).toMatchObject({ ci: null, revertedAt: null });
  await watch().tick();
  const commit = world.github.merged[0] ?? "";
  expect(details(id).outcome).toMatchObject({ ci: "failed", mergeCommit: commit, revertedAt: null });

  sh(world.repo, "pull", "--quiet", "origin", "main");
  sh(world.repo, "revert", "--no-edit", commit);
  sh(world.repo, "push", "--quiet", "origin", "HEAD:main");
  await watch().tick();
  expect(details(id).outcome?.revertCommit).toBe(sh(world.repo, "rev-parse", "HEAD"));
  expect(measure().quality[0]?.reverted.hits).toEqual([id]);
});

test("knows GitHub's own revert by the pull request's number", async () => {
  const id = await mergedRun();
  put(world.repo, "app/b.txt", "x");
  sh(world.repo, "add", ".");
  sh(world.repo, "commit", "--quiet", "-m", 'Revert "Polite greeting"\n\nReverts acme/shop#1');
  sh(world.repo, "push", "--quiet", "--force", "origin", "HEAD:main");
  await watch().tick();
  expect(details(id).outcome?.revertedAt).not.toBeNull();
});

test("finds the revert of any commit of a pull request merged by rebase, and of no other", async () => {
  world.script.developer = [writes("app/a.txt", "good morning\n"), writes("app/c.txt", "softer\n")];
  const id = await run();
  await decide(id, "approve");
  await decide(id, "send-back", "Softer");
  await decide(id, "approve");
  const published = world.github.heads[details(id).run.branch] ?? "";
  sh(world.repo, "commit", "--quiet", "--allow-empty", "-m", "someone else's");
  sh(world.repo, "fetch", "--quiet", "origin");
  sh(world.repo, "cherry-pick", `${details(id).run.baseCommit}..${published}`);
  const [last, first, foreign] = sh(world.repo, "log", "-3", "--format=%H").split("\n");
  sh(world.repo, "push", "--quiet", "origin", "HEAD:main");
  world.github.mergeCommit = last ?? "";
  world.github.state = "merged";
  await world.engine.tick();
  await watch().tick();
  expect(details(id).outcome).toMatchObject({ mergeCommit: last, revertedAt: null });

  sh(world.repo, "commit", "--quiet", "--allow-empty", "-m", `Revert\n\nThis reverts commit ${foreign}.`);
  sh(world.repo, "push", "--quiet", "origin", "HEAD:main");
  await watch().tick();
  expect(details(id).outcome?.revertedAt).toBeNull();

  sh(world.repo, "revert", "--no-edit", first ?? "");
  sh(world.repo, "push", "--quiet", "origin", "HEAD:main");
  await watch().tick();
  expect(details(id).outcome?.revertCommit).toBe(sh(world.repo, "rev-parse", "HEAD"));
});

test("a change the factory merged alone says nothing about what the user approves", () => {
  const id = clean();
  const other = clean();
  world.runs.addDecision(other, {
    isAutomatic: true,
    kind: "approve",
    reason: "",
    reviewMs: 0,
    stepId: null,
    waitingMs: 0
  });
  world.runs.update(other, { isToolPatch: true });
  const { attention } = measure();
  expect(attention.flatMap(({ withoutFixes }) => withoutFixes.runs)).toEqual([id]);
});

test("a pull request changed by hand before its merge is not approved without fixes", async () => {
  const id = await run();
  await decide(id, "approve");
  world.github.edited = "f".repeat(40);
  world.github.state = "merged";
  await world.engine.tick();
  expect(details(id).run.status).toBe("merged");
  expect(measure().attention[0]?.withoutFixes).toEqual({ hits: [], runs: [id] });
});

test("the user marks a bug and takes back a revert that was not one", async () => {
  const id = await mergedRun();
  const outcomes = watch();
  ok(outcomes.mark(id, { bugNote: "Wrong on Sundays", hasBug: true, isReverted: true }));
  expect(details(id).outcome).toMatchObject({ bugNote: "Wrong on Sundays" });
  expect(measure().quality[0]).toMatchObject({ bugs: { hits: [id] }, reverted: { hits: [id] } });
  ok(outcomes.mark(id, { bugNote: "", hasBug: false, isReverted: false }));
  expect(details(id).outcome).toMatchObject({ bugAt: null, revertedAt: null });

  const open = blocked();
  expect(outcomes.mark(open, { bugNote: "x", hasBug: true, isReverted: false })[0]?.code).toBe("validation");
});

test("the real engine's runs give the same numbers as its history", async () => {
  world.script.developer = [writes("app/a.txt", "BUG\n"), writes("app/a.txt", "good morning\n")];
  const id = await run();
  await decide(id, "send-back", "Softer");
  await decide(id, "approve");
  await mergeRun(id);
  const answer = measure();
  expect(answer.fixes).toMatchObject([{ fixed: { hits: [id] }, rounds: { value: 2 } }]);
  expect(answer.flows).toMatchObject([{ approved: { hits: [id] }, costUsd: { value: details(id).run.costUsd } }]);
  expect(answer.attention).toMatchObject([{ changeClass: "features", withoutFixes: { hits: [], runs: [id] } }]);
});

test("a feature built by the real engine is paid for by its slices", async () => {
  useMonorepo();
  const [slice] = await prepare();
  const id = await start(slice ?? world.task);
  await decide(id, "approve");
  await mergeRun(id);
  const [feature] = measure().flows;
  const planning = world.runs.list().find((item) => item.flow === RunFlow.FEATURE);
  expect(feature).toMatchObject({ approved: { hits: [id], runs: [id] }, flow: "feature" });
  expect(feature?.costUsd.value).toBeCloseTo((planning?.costUsd ?? 0) + details(id).run.costUsd);
});

test("the routes answer with the same and refuse a filter that is none", async () => {
  const id = clean();
  const app = statisticsRoutes({ database: world.storage.database, now: () => new Date(clock), outcomes: watch() });
  const good = await app.request("/api/statistics?projectId=p1&days=30");
  expect(await good.json()).toMatchObject({ runs: { [id]: {} }, total: 1 });
  expect((await app.request("/api/statistics?flow=none")).status).toBe(422);
  expect(await (await app.request("/api/statistics/members/dev")).json()).toMatchObject({ recent: [id] });
  const put = { body: JSON.stringify({ bugNote: "", hasBug: true, isReverted: false }), method: "PUT" };
  expect((await app.request(`/api/runs/${id}/outcome`, put)).status).toBe(422);
});
