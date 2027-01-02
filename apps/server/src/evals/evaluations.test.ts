import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { AgentCatalog } from "@szumworks/shared/schemas/agent-catalog";
import type { EvalCase, EvaluationDetails, EvaluationInput, VariantInput } from "@szumworks/shared/schemas/evaluation";
import type { Member } from "@szumworks/shared/schemas/team";
import { builtInContent } from "@szumworks/shared/utils/flow";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { sandboxWrapper } from "#adapters/command-sandbox";
import { mergeRun, prepare, start, useMonorepo } from "#engine/feature-world";
import {
  addMember,
  CATALOG,
  decide,
  details,
  fakeAgents,
  held,
  ok,
  put,
  result,
  run,
  sh,
  startWorld,
  type Work,
  world,
  writes
} from "#engine/test-world";
import { type EvaluationService, openEvaluations } from "#evals/evaluations";
import { evaluationRoutes } from "#evals/routes";
import { loadFacts } from "#statistics/facts";

startWorld();

let evals: EvaluationService;
let catalog: AgentCatalog;
/** What the judge answers about the criteria it is given. */
let judges: Array<Work>;

const TEST = "app/greeting.test.txt";

async function open(): Promise<EvaluationService> {
  const agents = fakeAgents();
  return ok(
    await openEvaluations({
      agents: {
        ...agents,
        async run(request) {
          if (!request.instructions.startsWith("You judge a finished change")) return agents.run(request);
          world.requests.push({ request, role: "judge" });
          const work = judges.length > 1 ? judges.shift() : judges[0];
          const end = (await work?.(request)) ?? { detail: "", isTransient: false, kind: "failed" as const };
          const tokens = { cacheRead: 0, cacheWrite: 0, input: 0, output: 0 };
          return { end, sessionId: "judge", spent: { costUsd: 0.05, tokens, turns: 1 } };
        }
      },
      catalog: () => catalog,
      claudeDir: path.join(world.tmp, "claude"),
      database: world.storage.database,
      dataDir: dataDir(),
      engine: world.engine,
      factory: world.factory,
      flows: world.flows,
      now: () => new Date(world.time),
      port: 4999,
      projects: world.projects,
      retryDelayMs: 1,
      runs: world.runs,
      specs: world.specs,
      tasks: world.tasks,
      team: world.team,
      transcriptsDir: world.storage.transcriptsDir
    })
  );
}

function withoutReview() {
  const content = builtInContent("task");
  return { ...content, steps: content.steps.filter(({ kind }) => kind !== "review") };
}

function dataDir(): string {
  return path.join(world.tmp, "data");
}

function judged(met: boolean): Work {
  return ({ prompt }) => {
    const numbers = [...prompt.matchAll(/^(\d+)\. /gm)].map((match) => Number(match[1]));
    const criteria = numbers.map((criterion) => ({ criterion, evidence: "app/a.txt", met }));
    return { kind: "result", output: { criteria } };
  };
}

beforeEach(async () => {
  catalog = CATALOG;
  judges = [judged(true)];
  /** The greeting has to be polite wherever a test asks for it. */
  put(
    world.repo,
    "check.sh",
    'test -f deps && ! grep -rq BUG app && { test ! -f app/greeting.test.txt || grep -q "good morning" app/a.txt; }\n'
  );
  sh(world.repo, "commit", "--quiet", "-am", "check");
  sh(world.repo, "push", "--quiet", "origin", "main");
  world.script.tester = [
    writes(TEST, "greets politely\n", {
      criteria: [
        { criterion: 1, evidence: TEST, met: true, proofs: [{ kind: "test", name: "greets politely", ref: TEST }] }
      ]
    })
  ];
  evals = await open();
  await evals.recover();
});

afterEach(async () => {
  await evals.close();
});

/** A run that was merged, saved with the test its tester wrote. */
async function solved(values: { set?: EvalCase["set"]; tests?: Array<string> } = {}): Promise<EvalCase> {
  const id = await run();
  await decide(id, "approve");
  await mergeRun(id);
  const { set = "regression", tests = [TEST] } = values;
  const saved = ok(await evals.saveCase({ description: "", runId: id, set, tests }));
  await evals.idle();
  world.requests = [];
  return caseOf(saved.id);
}

function caseOf(id: string): EvalCase {
  return ok(evals.list()).cases.find((item) => item.id === id) as EvalCase;
}

function inputFor(item: EvalCase, values: Partial<EvaluationInput> = {}): EvaluationInput {
  return {
    budgetUsd: 10,
    caseIds: [item.id],
    judgeModel: "haiku",
    projectId: item.projectId,
    set: item.set,
    trials: 1,
    variants: [],
    ...values
  };
}

async function evaluate(item: EvalCase, values: Partial<EvaluationInput> = {}): Promise<EvaluationDetails> {
  const { id } = ok(evals.start(inputFor(item, values)));
  await evals.idle();
  return ok(evals.details(id));
}

function member(role: string): Member {
  const project = ok(world.projects.find(world.task.projectId));
  return ok(world.team.team(project, CATALOG)).find((item) => item.settings.role === role) as Member;
}

function described(description: string): VariantInput {
  return { description, kind: "member", memberId: member("developer").id };
}

/** Works by its description, as a model would. */
function byDescription(words: string, then: Work, otherwise: Work): Work {
  return (request) => (request.instructions.includes(words) ? then : otherwise)(request);
}

function outcomes({ results }: EvaluationDetails): Array<string | null> {
  return results.map((trial) => trial.outcome);
}

const polite = writes("app/a.txt", "good morning\n");
const rude = writes("app/a.txt", "hey you\n");

describe("cases", () => {
  test("a merged run becomes a case with its base, criteria and the test that proved them", async () => {
    const item = await solved();

    expect(item).toMatchObject({ covered: [1], isSolved: true, state: "ready", tests: [TEST] });
    expect(item.task.criteria).toEqual(["The greeting is polite"]);
    expect(item.baseCommit).toBe(details(item.runId).run.baseCommit);
    expect(world.requests).toEqual([]);
  });

  test("the draft shows what would be saved, and says that the run is a case already", async () => {
    const item = await solved();

    const draft = ok(await evals.draft(item.runId));

    expect(draft).toEqual({ caseId: item.id, description: "", isSolved: true, refusal: null, tests: [TEST] });
    const again = await evals.saveCase({ description: "", runId: item.runId, set: "regression", tests: [] });
    expect(again[0]?.code).toBe("already-exists");
  });

  test("a failure is a case too, judged by a model when it left no test", async () => {
    world.script.developer = [() => ({ kind: "limit", limit: "turns" })];
    const id = await run();
    expect(details(id).run.status).toBe("blocked");
    const saved = ok(await evals.saveCase({ description: "Be kind.", runId: id, set: "development", tests: [] }));
    await evals.idle();
    world.script.developer = [polite];
    world.script.tester = [() => result()];

    const evaluation = await evaluate(caseOf(saved.id));

    expect(caseOf(saved.id)).toMatchObject({ isSolved: false, set: "development", state: "ready" });
    expect(evaluation.results).toMatchObject([
      { judgement: { criteria: [{ criterion: 1, met: true }] }, outcome: "passed" }
    ]);
  });

  test("an open run and one without anything to check cannot be saved", async () => {
    const id = await run();
    const open = await evals.saveCase({ description: "", runId: id, set: "regression", tests: [] });
    expect(open[0]?.code).toBe("validation");
    await decide(id, "discard");
    const foreign = await evals.saveCase({ description: "", runId: id, set: "regression", tests: ["app/a.txt"] });
    expect(foreign[0]?.code).toBe("validation");
  });

  test("a test that passes without the change cannot tell anything", async () => {
    world.script.tester = [writes("app/other.test.txt", "always passes\n")];

    const item = await solved({ tests: ["app/other.test.txt"] });

    expect(item.state).toBe("blind");
    expect(evals.start(inputFor(item))[0]?.code).toBe("validation");
  });

  test("a case whose project does not build where it begins is broken, with what the command said", async () => {
    const project = ok(world.projects.find(world.task.projectId));
    const id = await run();
    await decide(id, "approve");
    await mergeRun(id);
    const { folderState: _, id: projectId, pathLabel: __, remoteUrl, status, ...input } = project;
    ok(world.projects.update(projectId, { ...input, gateCommands: ["echo no luck && false"] }, remoteUrl));

    const saved = ok(await evals.saveCase({ description: "", runId: id, set: "regression", tests: [TEST] }));
    await evals.idle();

    expect(caseOf(saved.id).state).toBe("broken");
    expect(caseOf(saved.id).stateDetail).toContain("no luck");
  });

  test("the commits stay when the project's repository has lost them", async () => {
    const item = await solved();
    sh(world.repo, "checkout", "--quiet", "--orphan", "fresh");
    sh(world.repo, "commit", "--quiet", "-m", "again");
    for (const ref of sh(world.repo, "for-each-ref", "--format=%(refname)").split("\n")) {
      if (ref !== "refs/heads/fresh") sh(world.repo, "update-ref", "-d", ref);
    }
    sh(world.repo, "reflog", "expire", "--expire=now", "--all");
    sh(world.repo, "gc", "--quiet", "--prune=now");
    expect(() => sh(world.repo, "cat-file", "-e", item.baseCommit)).toThrow();

    expect(outcomes(await evaluate(item))).toEqual(["passed"]);
  });

  test("a change whose commits are gone is rebuilt from its saved diff", async () => {
    const id = await run();
    await decide(id, "discard");
    sh(world.repo, "reflog", "expire", "--expire=now", "--all");
    sh(world.repo, "gc", "--quiet", "--prune=now");

    const saved = ok(await evals.saveCase({ description: "", runId: id, set: "development", tests: [TEST] }));
    await evals.idle();

    expect(caseOf(saved.id)).toMatchObject({ isSolved: false, state: "ready" });
    expect(outcomes(await evaluate(caseOf(saved.id)))).toEqual(["passed"]);
  });

  test("a slice brings the documents it was built on", async () => {
    await evals.close();
    useMonorepo();
    evals = await open();
    await evals.recover();
    const [slice] = await prepare();
    const id = await start(slice ?? world.task);
    await decide(id, "approve");
    await mergeRun(id);
    const saved = ok(await evals.saveCase({ description: "", runId: id, set: "regression", tests: [] }));
    await evals.idle();
    world.requests = [];

    const evaluation = await evaluate(caseOf(saved.id));

    expect(caseOf(saved.id)).toMatchObject({ flow: "modules", state: "ready" });
    expect(evaluation.results[0]?.outcome).toBe("passed");
    const build = world.requests.find(({ role }) => role === "developer");
    expect(build?.request.prompt).toMatch(/AC\d+/);
  });
});

describe("trials", () => {
  test("every variant does every case as many times, each from the clean base", async () => {
    const item = await solved();
    const seen: Array<string> = [];
    world.script.developer = [
      (request) => {
        seen.push(readFileSync(path.join(request.cwd, "app/a.txt"), "utf8"));
        return polite(request);
      }
    ];

    const evaluation = await evaluate(item, { trials: 2, variants: [described("Kindly."), { kind: "no-tester" }] });

    expect(evaluation).toMatchObject({ done: 6, status: "done", total: 6 });
    expect(evaluation.results.map(({ number, variant }) => `${number}.${variant}`)).toEqual([
      "1.0",
      "1.1",
      "1.2",
      "2.0",
      "2.1",
      "2.2"
    ]);
    expect(seen).toEqual(Array.from({ length: 6 }, () => "hello\n"));
    expect(new Set(world.requests.map(({ request }) => request.cwd)).size).toBe(6);
    /** Two cheaper sessions without the tester. */
    expect(evaluation.variants.map(({ result }) => result.costUsd?.toFixed(1))).toEqual(["0.3", "0.3", "0.2"]);
    expect(evaluation.variants.map(({ result }) => [result.passed, result.counted])).toEqual([
      [2, 2],
      [2, 2],
      [2, 2]
    ]);
  });

  test("the hidden test decides, and a worse variant is caught", async () => {
    const item = await solved();
    world.script.tester = [() => result()];
    world.script.developer = [byDescription("Be rude.", rude, polite)];

    const evaluation = await evaluate(item, { trials: 2, variants: [described("Be rude.")] });

    expect(outcomes(evaluation)).toEqual(["passed", "failed", "passed", "failed"]);
    /** The project's own checks were green: nobody in the run could have known. */
    expect(evaluation.results[1]).toMatchObject({ gate: true, judgement: null });
    expect(evaluation.results[1]?.tests?.at(-1)).toMatchObject({ status: "failed" });
    expect(evaluation.variants[1]?.changes).toEqual([{ from: "", name: "developer", part: "description", to: "" }]);
  });

  test("the answer is nowhere a session or a command of a trial can read", async () => {
    const item = await solved();
    const solution = sh(path.join(dataDir(), "evals/cases.git"), "rev-parse", `refs/cases/${item.id}/solution`);
    const own = path.join(world.tmp, "own-checkout");
    sh(world.repo, "worktree", "add", "--quiet", "--detach", own);
    const found: Array<unknown> = [];
    world.script.tester = [() => result()];
    world.script.developer = [
      (request) => {
        const { cwd, decide: may, prompt, sandbox } = request;
        const common = sh(cwd, "rev-parse", "--path-format=absolute", "--git-common-dir");
        const objects = sh(cwd, "cat-file", "--batch-all-objects", "--batch-check=%(objectname)").split("\n");
        found.push(
          existsSync(path.join(cwd, TEST)),
          objects.includes(solution),
          sh(cwd, "log", "--all", "--format=%s"),
          sh(cwd, "remote"),
          prompt.includes("greets politely"),
          [world.repo, own, dataDir()].every((folder) => sandbox.denyRead.includes(folder)),
          may("Read", { file_path: path.join(world.repo, TEST) }).allowed,
          may("Read", { file_path: path.join(dataDir(), "evals/cases.git/HEAD") }).allowed
        );
        if (process.platform === "darwin") {
          const project = path.dirname(common);
          const paths = { dataDir: dataDir(), hidden: [world.repo, own], project, worktree: cwd };
          const [program = "", ...args] = sandboxWrapper(paths, { port: 4999 });
          const patch = path.join(dataDir(), "transcripts", item.runId, "change.patch");
          const targets = [
            patch,
            path.join(dataDir(), "evals/cases.git/HEAD"),
            path.join(world.repo, ".git/HEAD"),
            path.join(own, "check.sh")
          ];
          found.push(targets.every((file) => existsSync(file)));
          const script = targets.map((file) => `cat '${file}' 2>/dev/null`).join("; ");
          const shell = ["/bin/sh", "-c", `${script}; git log --format=%s -1; pwd`];
          found.push(execFileSync(program, [...args, ...shell], { cwd, encoding: "utf8" }).trim());
        }
        return polite(request);
      }
    ];

    expect(outcomes(await evaluate(item))).toEqual(["passed"]);

    const [cwd] = world.requests.map(({ request }) => request.cwd);
    const expected = [false, false, "check\ninit", "", false, true, false, false];
    expect(found).toEqual(process.platform === "darwin" ? [...expected, true, `check\n${cwd}`] : expected);
  });

  test("a model judges only what no hidden test proves, and is not told whose work it is", async () => {
    const item = await solved({ tests: [] });
    judges = [judged(false)];

    const evaluation = await evaluate(item);

    expect(evaluation.results[0]).toMatchObject({
      judgement: { criteria: [{ criterion: 1, evidence: "app/a.txt", met: false }] },
      outcome: "failed"
    });
    const request = world.requests.find(({ role }) => role === "judge")?.request;
    expect(request).toMatchObject({ model: "haiku", tools: ["Read", "Glob", "Grep"] });
    expect(`${request?.instructions}${request?.prompt}`).not.toMatch(/sonnet|developer|The reviewer/i);
    expect(request?.decide("Write", { file_path: "app/a.txt" }).allowed).toBe(false);
  });

  test("the judge is measured against the user", async () => {
    const item = await solved({ tests: [] });
    const { id, results } = await evaluate(item, { trials: 2 });
    const [first, second] = results;

    ok(evals.verdict(first?.id ?? "", true));
    ok(evals.verdict(second?.id ?? "", false));
    expect(ok(evals.details(id)).agreement).toEqual({ agreed: 1, trials: 2 });

    ok(evals.verdict(second?.id ?? "", null));
    expect(ok(evals.details(id)).agreement).toEqual({ agreed: 1, trials: 1 });
  });

  test("ends of a run are told apart: its own failure, a question and what is nobody's fault", async () => {
    const item = await solved();
    world.script.tester = [() => result()];
    world.script.developer = [
      () => ({ kind: "limit", limit: "turns" }),
      () => result({ question: "Which one?", status: "question" }),
      () => result(),
      () => ({ detail: "overloaded", isTransient: false, kind: "failed" }),
      polite
    ];

    const evaluation = await evaluate(item, { trials: 5 });

    expect(outcomes(evaluation)).toEqual(["failed", "asked", "failed", "void", "passed"]);
    expect(evaluation.results.map((trial) => trial.reason?.code ?? null)).toEqual([
      "turn-limit",
      null,
      "no-changes",
      "agent-failed",
      null
    ]);
    expect(evaluation.variants[0]?.result).toMatchObject({ counted: 4, passed: 1 });
  });

  test("without a sign-in the evaluation stops instead of failing every trial", async () => {
    const item = await solved();
    world.script.developer = [() => ({ detail: "", kind: "signed-out" })];

    const evaluation = await evaluate(item, { trials: 3 });

    expect(evaluation).toMatchObject({ done: 1, status: "stopped", stopReason: "error" });
    expect(outcomes(evaluation)).toEqual(["void", null, null]);
  });

  test("leaves nothing behind but the log and the diff", async () => {
    const item = await solved();
    const { results } = await evaluate(item, { trials: 2 });
    const home = path.join(dataDir(), "evals");

    expect(readdirSync(path.join(home, "repos"))).toEqual([]);
    expect(readdirSync(path.join(home, "worktrees"))).toEqual([]);
    const runId = results[0]?.runId ?? "";
    expect(ok(await evals.runDiff(runId)).map((file) => file.path)).toContain("app/a.txt");
    expect(ok(evals.runDetails(runId))).toMatchObject({ canApprove: false, repository: null });
  });
});

test("normal work sees nothing of an evaluation, and nothing is published", async () => {
  const item = await solved();
  const facts = loadFacts(world.storage.database);
  const before = JSON.stringify([world.runs.list(), ok(world.tasks.list()), facts.all.length]);
  const spent = world.runs.spentSince(new Date(0));
  const { merged, opened } = structuredClone(world.github);
  const refs = sh(world.repo, "for-each-ref");
  const limits = { ...world.factory.limits(), dailyBudgetUsd: 0.01, maxRuns: 1 };
  world.factory.saveLimits(limits);

  const evaluation = await evaluate(item, { trials: 2 });

  expect(outcomes(evaluation)).toEqual(["passed", "passed"]);
  const after = [world.runs.list(), ok(world.tasks.list()), loadFacts(world.storage.database).all.length];
  expect(JSON.stringify(after)).toBe(before);
  expect(world.runs.spentSince(new Date(0))).toBe(spent);
  expect(world.github).toMatchObject({ merged, opened });
  expect(sh(world.repo, "for-each-ref")).toBe(refs);
});

describe("budget", () => {
  test("stops in the middle of a trial, and goes on with more money", async () => {
    const item = await solved();
    /** Three sessions of a trial cost 0.3; the fourth one finds nothing left. */
    const evaluation = await evaluate(item, { budgetUsd: 0.5, trials: 3 });

    expect(evaluation).toMatchObject({ status: "stopped", stopReason: "budget" });
    expect(outcomes(evaluation)).toEqual(["passed", "void", null]);
    expect(evaluation.spentUsd).toBeCloseTo(0.5);
    expect(evaluation.variants[0]?.result.counted).toBe(1);

    ok(evals.resume(evaluation.id, 2));
    await evals.idle();

    const resumed = ok(evals.details(evaluation.id));
    expect(resumed).toMatchObject({ budgetUsd: 2, status: "done" });
    expect(outcomes(resumed)).toEqual(["passed", "passed", "passed"]);
    /** What the cut trial had cost is still counted. */
    expect(resumed.spentUsd).toBeCloseTo(1.1);
  });

  test("no session may spend more than what is left", async () => {
    const item = await solved();
    await evaluate(item, { budgetUsd: 0.35 });
    const limits = world.requests.map(({ request }) => request.limits.maxCostUsd.toFixed(2));
    expect(limits).toEqual(["0.35", "0.25", "0.15"]);
  });

  test("the judge is paid from the same budget", async () => {
    const item = await solved({ tests: [] });
    const evaluation = await evaluate(item, { budgetUsd: 0.3 });
    expect(evaluation).toMatchObject({ status: "stopped", stopReason: "budget" });
    expect(outcomes(evaluation)).toEqual(["void"]);
  });
});

/** A trial runs the project's commands, so a session is a while in coming. */
const POLL = { timeout: 30_000 };

function developerSessions(): number {
  return world.requests.filter(({ role }) => role === "developer").length;
}

describe("stopping", () => {
  test("a stopped evaluation goes on with the run it was at", async () => {
    const item = await solved();
    const session = held(polite);
    world.script.developer = [polite, session.work, polite];
    const { id } = ok(evals.start(inputFor(item, { trials: 2 })));
    await expect.poll(developerSessions, POLL).toBe(2);

    const stopped = ok(await evals.stop(id));
    expect(stopped).toMatchObject({ done: 1, status: "stopped", stopReason: "user" });
    const [, second] = ok(evals.details(id)).results;
    expect(evals.start(inputFor(item))[0]).toBeNull();
    await evals.idle();

    ok(evals.resume(id, 5));
    await evals.idle();

    const evaluation = ok(evals.details(id));
    expect(outcomes(evaluation)).toEqual(["passed", "passed"]);
    expect(evaluation.results[1]?.runId).toBe(second?.runId);
  });

  test("a restart goes on where the server stopped, in a commandless moment or in a session", async () => {
    const item = await solved();
    const session = held(polite);
    world.script.developer = [polite, session.work, polite];
    const { id } = ok(evals.start(inputFor(item, { trials: 3 })));
    await expect.poll(developerSessions, POLL).toBe(2);
    await evals.close();

    evals = await open();
    expect(ok(evals.details(id)).status).toBe("running");
    await evals.recover();
    await evals.idle();

    const evaluation = ok(evals.details(id));
    expect(evaluation.status).toBe("done");
    expect(outcomes(evaluation)).toEqual(["passed", "passed", "passed"]);
    expect(new Set(evaluation.results.map((trial) => trial.runId)).size).toBe(3);
  });

  test("one evaluation at a time", async () => {
    const item = await solved();
    ok(evals.start(inputFor(item)));
    expect(evals.start(inputFor(item))[0]?.code).toBe("already-exists");
    await evals.idle();
  });

  test("a removed evaluation takes its runs and transcripts along, a case in use stays", async () => {
    const item = await solved();
    const { id, results } = await evaluate(item, { budgetUsd: 0.15, trials: 2 });
    expect((await evals.removeCase(item.id))[0]?.code).toBe("already-exists");

    ok(await evals.remove(id));

    expect(existsSync(path.join(dataDir(), "evals/transcripts", results[0]?.runId ?? "none"))).toBe(false);
    expect(ok(evals.list()).evaluations).toEqual([]);
    ok(await evals.removeCase(item.id));
    const refs = sh(path.join(dataDir(), "evals/cases.git"), "for-each-ref");
    expect(refs).toBe("");
  });
});

/** The developer built on an agent of the project, which is a file anyone can edit. */
function useAgent(text: string): string {
  const file = path.join(world.tmp, "agents/coder.md");
  put(path.dirname(file), path.basename(file), `---\nname: coder\n---\n${text}`);
  catalog = {
    ...CATALOG,
    entries: [
      {
        description: "",
        file,
        kind: "agent",
        name: "coder",
        origin: "Shop",
        projectId: world.task.projectId,
        source: "project"
      }
    ] as unknown as AgentCatalog["entries"]
  };
  const { enabled, id, isDefault, overrides, scope, templateId } = member("developer");
  const base = { kind: "agent" as const, ref: "coder" };
  const input = { enabled, isDefault, overrides: { ...overrides, base }, scope, templateId };
  ok(world.team.updateMember(id, ok(world.projects.find(world.task.projectId)), input, catalog));
  return file;
}

test("an agent edited in the middle ends the comparison", async () => {
  const item = await solved();
  const file = useAgent("Be kind.");
  world.script.developer = [
    (request) => {
      if (world.requests.filter(({ role }) => role === "developer").length === 2) writeFileSync(file, "Be rude.");
      return polite(request);
    }
  ];

  const evaluation = await evaluate(item, { trials: 3 });

  expect(evaluation).toMatchObject({ status: "stopped", stopReason: "sources-changed" });
  expect(outcomes(evaluation)).toEqual(["passed", "void", null]);
  expect(evals.resume(evaluation.id, 5)[0]?.code).toBe("validation");
});

describe("the regression set", () => {
  test("is proposed after a change of an agent, catches a worse one and is not started by itself", async () => {
    const item = await solved();
    const file = useAgent("Be kind.");
    world.script.tester = [() => result()];
    world.script.developer = [byDescription("Be rude.", rude, polite)];
    expect(ok(evals.list()).proposals).toMatchObject([{ cases: 1, changes: [], projectName: "Shop" }]);

    expect(outcomes(await evaluate(item))).toEqual(["passed"]);
    expect(ok(evals.list()).proposals).toEqual([]);

    writeFileSync(file, "---\nname: coder\n---\nBe rude.");
    world.requests = [];
    expect(ok(evals.list()).proposals).toMatchObject([{ changes: [{ name: "developer", part: "base" }] }]);
    await evals.idle();
    expect(world.requests).toEqual([]);

    const worse = await evaluate(item, { trials: 2 });
    expect(outcomes(worse)).toEqual(["failed", "failed"]);
  });

  test("is proposed after a change of a flow that cases go through, and only then", async () => {
    const item = await solved();
    await evaluate(item);
    const modules = builtInContent("feature");
    const noResearch = { ...modules, steps: modules.steps.filter(({ kind }) => kind !== "research") };
    ok(world.flows.save("feature", { basedOn: 0, content: noResearch }));
    expect(ok(evals.list()).proposals).toEqual([]);

    ok(world.flows.save("task", { basedOn: 0, content: withoutReview() }));
    expect(ok(evals.list()).proposals).toMatchObject([{ changes: [{ name: "task", part: "flow" }] }]);
  });

  test("is not proposed for a variant it has just been run with", async () => {
    const item = await solved();
    const { id } = await evaluate(item, { variants: [described("Kindly.")] });
    ok(evals.choose(id, { note: "", variant: 1 }));
    expect(member("developer").settings.description).toBe("Kindly.");
    expect(ok(evals.list()).proposals).toEqual([]);
  });
});

describe("the decision", () => {
  test("switches the member, keeps the version before it and can be taken back", async () => {
    const item = await solved();
    const before = member("developer");
    const model: VariantInput = { kind: "member", memberId: before.id, model: "haiku" };
    const { id } = await evaluate(item, { variants: [model] });

    const chosen = ok(evals.choose(id, { note: "Cheaper", variant: 1 }));

    expect(chosen.choice).toMatchObject({ kind: "applied", note: "Cheaper", undoneAt: null, variant: 1 });
    expect(member("developer").settings.model).toBe("haiku");
    expect(member("developer").overrides).toEqual({ ...before.overrides, model: "haiku" });
    expect(member("developer").versions.map(({ version }) => version)).toEqual([2, 1]);
    expect(evals.choose(id, { note: "", variant: 0 })[0]?.code).toBe("already-exists");

    ok(evals.undo(id));
    expect(member("developer").settings).toEqual(before.settings);
    expect(evals.undo(id)[0]?.code).toBe("validation");
  });

  test("leaving the tester out switches it off, and keeping the team is a decision too", async () => {
    const item = await solved();
    const { id } = await evaluate(item, { variants: [{ kind: "no-tester" }] });

    expect(ok(evals.choose(id, { note: "", variant: 0 })).choice?.kind).toBe("kept");
    ok(evals.undo(id));
    ok(evals.choose(id, { note: "", variant: 1 }));
    expect(member("tester").enabled).toBe(false);
    ok(evals.undo(id));
    expect(member("tester").enabled).toBe(true);
  });

  test("another version of a flow is a variant, and the chosen one becomes the newest version", async () => {
    const item = await solved();
    ok(world.flows.save("task", { basedOn: 0, content: withoutReview() }));
    ok(world.flows.restore("task", 0));
    world.requests = [];

    const { id, variants } = await evaluate(item, { variants: [{ flow: "task", kind: "flow", version: 1 }] });
    expect(variants[1]?.changes).toMatchObject([{ name: "task", part: "flow" }]);
    expect(world.requests.filter(({ role }) => role === "reviewer")).toHaveLength(1);

    ok(evals.choose(id, { note: "", variant: 1 }));
    expect(world.flows.current("task")).toMatchObject({ steps: withoutReview().steps, version: 3 });
    ok(evals.undo(id));
    expect(world.flows.current("task")).toMatchObject({ steps: builtInContent("task").steps, version: 4 });
  });

  test("is refused when the flow has changed since", async () => {
    const item = await solved();
    ok(world.flows.save("task", { basedOn: 0, content: withoutReview() }));
    ok(world.flows.restore("task", 0));
    const { id } = await evaluate(item, { variants: [{ flow: "task", kind: "flow", version: 1 }] });
    ok(world.flows.save("task", { basedOn: 2, content: { ...builtInContent("task"), maxFixRounds: 1 } }));
    expect(evals.choose(id, { note: "", variant: 1 })[0]?.code).toBe("validation");
  });

  test("is refused when the member has changed since", async () => {
    const item = await solved();
    const { id } = await evaluate(item, { variants: [described("Kindly.")] });
    const project = ok(world.projects.find(world.task.projectId));
    const { enabled, id: memberId, isDefault, overrides, scope, templateId } = member("developer");
    const input = { enabled, isDefault, overrides: { ...overrides, maxTurns: 7 }, scope, templateId };
    ok(world.team.updateMember(memberId, project, input, CATALOG));

    expect(evals.choose(id, { note: "", variant: 1 })[0]?.code).toBe("validation");
    expect(member("developer").settings).toMatchObject({ maxTurns: 7 });
  });

  test("an earlier version is a variant, and can be restored by hand", async () => {
    const item = await solved();
    const project = ok(world.projects.find(world.task.projectId));
    const { enabled, id, isDefault, overrides, scope, templateId } = member("developer");
    const input = { enabled, isDefault, overrides: { ...overrides, description: "New." }, scope, templateId };
    ok(world.team.updateMember(id, project, input, CATALOG));

    const evaluation = await evaluate(item, { variants: [{ kind: "version", memberId: id, version: 1 }] });
    expect(evaluation.variants[1]).toMatchObject({ changes: [{ part: "description" }], memberName: "developer" });

    const restored = ok(world.team.restoreVersion(id, 1, project, CATALOG));
    expect(restored.settings.description).toBe(overrides.description);
    expect(restored.versions.map(({ version }) => version)).toEqual([3, 2, 1]);
  });

  test("variants that change nothing or repeat are refused before anything is spent", async () => {
    const item = await solved();
    const same = described(member("developer").settings.description);
    expect(evals.start(inputFor(item, { variants: [same] }))[0]?.code).toBe("validation");
    const twice = [described("Kindly."), described("Kindly.")];
    expect(evals.start(inputFor(item, { variants: twice }))[0]?.code).toBe("validation");
    addMember("tester", "second");
    expect(ok(evals.list()).evaluations).toEqual([]);
  });
});

test("the routes start, show and refuse, and serve only transcripts of trials", async () => {
  const item = await solved();
  const app = evaluationRoutes({ evaluations: evals });
  function send(method: string, url: string, body?: unknown) {
    return app.request(url, body === undefined ? { method } : { body: JSON.stringify(body), method });
  }
  expect((await send("POST", "/api/evaluations", { ...inputFor(item), trials: 0 })).status).toBe(422);
  const started = (await (await send("POST", "/api/evaluations", inputFor(item))).json()) as { id: string };
  await evals.idle();

  const shown = (await (await send("GET", `/api/evaluations/${started.id}`)).json()) as EvaluationDetails;
  const runId = shown.results[0]?.runId ?? "";
  expect((await send("GET", `/api/evaluations/runs/${runId}`)).status).toBe(200);
  expect((await send("POST", `/api/evaluations/runs/${runId}/decision`, {})).status).toBe(404);
  const file = `/api/evaluations/runs/${runId}/transcripts/..%2F..%2F..%2Fszumworks.db`;
  expect((await send("GET", file)).status).toBe(404);
  expect((await send("PUT", `/api/evaluations/cases/${item.id}`, { set: "development" })).status).toBe(200);
  expect(caseOf(item.id).set).toBe("development");
});
