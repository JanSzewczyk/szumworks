import { existsSync } from "node:fs";
import path from "node:path";
import type { Proof } from "@szumworks/shared/schemas/run";
import { MemberRole } from "@szumworks/shared/types/team";
import { expect, test } from "vitest";
import { appTool } from "#adapters/agent-runner";
import {
  accepts,
  addCommand,
  changes,
  MODULES,
  plannedAs,
  prepare,
  specified,
  start,
  stepsOf,
  useMonorepo
} from "#engine/feature-world";
import {
  addMember,
  addTask,
  decide,
  details,
  held,
  newEngine,
  ok,
  put,
  result,
  sh,
  startWorld,
  type Work,
  world
} from "#engine/test-world";

startWorld();

const IN_ORDER = ["apps/api", "packages/client", "apps/web"];

function task(modulePaths: Array<string> = MODULES, criteria = ["AC1: It greets"]) {
  return addTask("Greet everywhere", { criteria, modulePaths });
}

function blocking(text: string, file: string | null = null): Work {
  return () => result({ findings: [{ file, line: null, severity: "blocking", text }] });
}

function files(id: string): Promise<Array<string>> {
  return world.engine.diff(id).then((diff) => ok(diff).map((file) => file.path));
}

test("modules are changed in the order of their dependencies, each with its own checks", async () => {
  useMonorepo();
  addCommand("cat ../../apps/api/a.txt > generated.txt", "packages/client");
  const id = await start(task());

  expect(stepsOf(id)).toEqual([
    "prepare:passed",
    "baseline:passed",
    "build(api):passed",
    "tests(api):passed",
    "module-gate(api):passed",
    "build(client):passed",
    "tests(client):passed",
    "module-gate(client):passed",
    "build(web):passed",
    "tests(web):passed",
    "module-gate(web):passed",
    "gate:passed",
    "verify:skipped",
    "review:passed",
    "qa:passed",
    "decision:waiting"
  ]);
  expect(details(id).run).toMatchObject({ modulePaths: IN_ORDER, status: "waiting-decision" });
  const review = world.requests.find((item) => item.role === "reviewer")?.request.prompt;
  expect(review).toContain("no specification, plan or task list besides what is written here");
  expect(await files(id)).toEqual(["apps/api/a.txt", "apps/web/a.txt", "packages/client/generated.txt"]);
  const builders = details(id).steps.filter((step) => step.kind === "build");
  expect(builders.map((step) => step.memberName)).toEqual(["developer", "generator", "developer"]);
});

test("a module whose checks stay red holds back the ones after it", async () => {
  useMonorepo();
  world.script.developer = [changes("RED 1"), changes("RED 2"), changes("RED 3")];
  const id = await start(task());

  expect(stepsOf(id).slice(2)).toEqual([
    "build(api):passed",
    "tests(api):passed",
    "module-gate(api):failed",
    "fixes(api)1:passed",
    "module-gate(api)1:failed",
    "fixes(api)2:passed",
    "module-gate(api)2:failed",
    "decision2:waiting"
  ]);
  expect(details(id)).toMatchObject({ canApprove: false, run: { status: "waiting-decision" } });
});

test("a module repaired in time lets the next one start", async () => {
  useMonorepo();
  world.script.developer = [changes("RED"), changes("fixed"), changes("good")];
  const id = await start(task(["apps/api", "apps/web"]));
  expect(stepsOf(id).slice(4, 9)).toEqual([
    "module-gate(api):failed",
    "fixes(api)1:passed",
    "module-gate(api)1:passed",
    "build(web):passed",
    "tests(web):passed"
  ]);
  expect(details(id).run.status).toBe("waiting-decision");
});

test("edits outside the module being worked on are taken back", async () => {
  useMonorepo();
  world.script.developer = [
    (request) => {
      put(request.cwd, "apps/web/a.txt", "too early\n");
      return changes("good")(request);
    },
    changes("good")
  ];
  const id = await start(task(["apps/api", "apps/web"]));
  const build = details(id).steps.find((step) => step.kind === "build");
  expect(build).toMatchObject({ changedFiles: ["apps/api/a.txt"], revertedFiles: ["apps/web/a.txt"] });
});

test("what the last checks find is repaired together, only in the modules it is about", async () => {
  useMonorepo();
  addMember(MemberRole.REVIEWER, "second reviewer", { kind: "modules", paths: ["apps/web"] });
  world.script.reviewer = [blocking("No tone", "apps/web/a.txt"), blocking("No name", "apps/web/a.txt"), accepts()];
  world.script.qa = [blocking("Nothing on the page", "apps/web/a.txt"), accepts()];
  world.script.developer = [changes("good"), changes("good"), changes("better"), changes("best")];
  const id = await start(task(["apps/api", "apps/web"]));

  const after = stepsOf(id).slice(stepsOf(id).indexOf("gate:passed"));
  expect(after).toEqual([
    "gate:passed",
    "verify:skipped",
    "review:failed",
    "review:failed",
    "qa:failed",
    "fixes(web)1:passed",
    "module-gate(web)1:passed",
    "gate1:passed",
    "verify1:skipped",
    "review1:passed",
    "review1:passed",
    "qa1:passed",
    "decision1:waiting"
  ]);
  const fixes = world.requests.filter((item) => item.role === "developer").at(-1)?.request.prompt ?? "";
  for (const text of ["No tone", "No name", "Nothing on the page"]) expect(fixes).toContain(text);
});

test("a red gate of the whole repository goes back to every module, and a command runs again with its source", async () => {
  useMonorepo();
  addCommand("cat ../../apps/api/a.txt > generated.txt", "packages/client");
  world.script.developer = [changes("BUG"), changes("fixed")];
  const id = await start(task(["apps/api", "packages/client"]));
  expect(stepsOf(id).slice(-10)).toEqual([
    "gate:failed",
    "fixes(api)1:passed",
    "module-gate(api)1:passed",
    "fixes(client)1:passed",
    "module-gate(client)1:passed",
    "gate1:passed",
    "verify1:skipped",
    "review1:passed",
    "qa1:passed",
    "decision1:waiting"
  ]);
});

test("a criterion is proved by what the server can check, and by nothing an agent only says", async () => {
  useMonorepo();
  const criteria = ["AC1: tested", "AC2: run", "AC3: claimed", "AC4: pictured"];
  world.script.developer = [
    (request) => {
      put(request.cwd, "apps/api/greeting.test.txt", 'test("greets politely")\n');
      return changes("good")(request);
    }
  ];
  /** With the whole path of the checkout, as agents like to write it. */
  function greet(cwd: string): string {
    return `npm --prefix ${cwd}/apps/api run greet`;
  }
  function proofs(cwd: string): Array<Proof> {
    return [
      { kind: "test", name: "greets politely", ref: "apps/api/greeting.test.txt" },
      { kind: "command", name: "", ref: greet(cwd) },
      { kind: "test", name: "greets nobody", ref: "apps/api/greeting.test.txt" },
      { kind: "screenshot", name: "The page", ref: "14-1" }
    ];
  }
  world.script.reviewer = [
    (request) => {
      request.onEvent({ id: "1", input: { command: greet(request.cwd) }, tool: "Bash", type: "tool-start" });
      request.onEvent({ id: "1", isError: false, output: "Good morning", type: "tool-end" });
      request.onEvent({ id: "2", input: { command: "npm run greet | tail -n 5" }, tool: "Bash", type: "tool-start" });
      request.onEvent({ id: "2", isError: false, output: "Error", type: "tool-end" });
      request.onEvent({ id: "3", input: { command: "npm run greet\ntrue" }, tool: "Bash", type: "tool-start" });
      request.onEvent({ id: "3", isError: false, output: "Error", type: "tool-end" });
      const claimed = {
        criterion: 2,
        evidence: "",
        met: true,
        proofs: [
          { kind: "command", name: "", ref: "npm run never" },
          { kind: "command", name: "", ref: "npm run greet | tail -n 5" },
          { kind: "command", name: "", ref: "npm run greet true" },
          { kind: "test", name: "good", ref: "apps/api/a.txt" }
        ]
      };
      const verdict = accepts(...proofs(request.cwd))(request);
      return Promise.resolve(verdict).then((end) => {
        if (end.kind === "result") (end.output as { criteria: Array<unknown> }).criteria.push(claimed);
        return end;
      });
    }
  ];
  const id = await start(task(["apps/api", "apps/web"], criteria));

  const { evidence } = details(id);
  expect(evidence.map(({ criterion, isValid, ref }) => [criterion, ref, isValid])).toEqual([
    [1, "apps/api/greeting.test.txt", true],
    [2, "npm --prefix apps/api run greet", true],
    [3, "apps/api/greeting.test.txt", false],
    [4, "14-1", false],
    [2, "npm run never", false],
    [2, "npm run greet | tail -n 5", false],
    [2, "npm run greet true", false],
    [2, "apps/api/a.txt", false]
  ]);
  expect(evidence[1]?.text).toBe("Good morning");

  await decide(id, "approve");
  const [body = ""] = world.github.opened;
  expect(body).toContain("[x] AC1: tested");
  expect(body).toContain("`npm --prefix apps/api run greet`");
  expect(body).toMatch(/\[ \] AC3: claimed\n.*\n {2}- \*\*Bez dowodu\*\*/);
});

test("evidence of an earlier version stops counting when the change goes on", async () => {
  useMonorepo();
  put(world.repo, "apps/web/b.txt", "");
  world.script.reviewer = [
    (request) => {
      request.onEvent({ id: "1", input: { command: "npm run greet" }, tool: "Bash", type: "tool-start" });
      request.onEvent({ id: "1", isError: false, output: "Good morning", type: "tool-end" });
      return accepts({ kind: "command", name: "", ref: "npm run greet" })(request);
    },
    accepts()
  ];
  world.script.developer = [changes("good"), changes("good"), changes("better")];
  const id = await start(task(["apps/api", "apps/web"]));
  expect(details(id).evidence.map((item) => item.isValid)).toEqual([true]);
  await decide(id, "send-back", "Warmer, please.");
  expect(details(id).run.status).toBe("waiting-decision");
  expect(details(id).evidence.map((item) => item.isValid)).toEqual([false]);
});

test("QA looks at the running app through the server's browser and its pictures are evidence", async () => {
  useMonorepo();
  put(
    world.repo,
    "serve.mjs",
    `import { readFileSync } from "node:fs";
import { createServer } from "node:http";
createServer((_, answer) => {
  answer.setHeader("Content-Type", "text/html");
  answer.end("<title>Shop</title><h1>" + readFileSync("apps/web/a.txt") + "</h1><button onclick=\\"document.title='Clicked'\\">Greet</button>");
}).listen(Number(process.env.PORT), "127.0.0.1");
`
  );
  sh(world.repo, "add", ".");
  sh(world.repo, "commit", "--quiet", "-m", "app");
  sh(world.repo, "push", "--quiet", "origin", "main");
  const {
    folderState: _,
    id: projectId,
    pathLabel: __,
    remoteUrl,
    status: ___,
    ...input
  } = ok(world.projects.find(world.task.projectId));
  ok(
    world.projects.update(
      projectId,
      { ...input, startCommand: "node serve.mjs", startUrl: "http://127.0.0.1:{port}" },
      remoteUrl
    )
  );
  const seen: Array<string> = [];
  world.script.qa = [
    async (request) => {
      async function use(name: string, values: Record<string, unknown>): Promise<string> {
        const answer = await request.appTools.find((tool) => tool.name === name)?.run(values);
        seen.push(answer?.text ?? "");
        return answer?.text ?? "";
      }
      await use("open", { path: "/" });
      await use("click", { name: "Greet", role: "button" });
      await use("open", { path: "https://example.com" });
      const [, ref = ""] = /Screenshot (\S+)/.exec(await use("screenshot", {})) ?? [];
      return accepts({ kind: "screenshot", name: "The greeting", ref })(request);
    }
  ];
  const id = await start(task(["apps/api", "apps/web"]));

  expect(seen[0]).toContain("good morning");
  expect(seen[1]).toContain('"Clicked"');
  expect(seen[2]).toContain("Only the app itself");
  const [proof] = details(id).evidence;
  expect(proof).toMatchObject({ criterion: 1, isValid: true, kind: "screenshot", name: "The greeting" });
  expect(
    ok(world.engine.screen(id, proof?.id ?? 0))
      .subarray(1, 4)
      .toString()
  ).toBe("PNG");
  expect(appTool("open")).toBe("mcp__app__open");
  expect(existsSync(path.join(world.repo, "screens"))).toBe(false);
}, 60_000);

test("a project without a start command says so to QA and to the user", async () => {
  useMonorepo();
  const id = await start(task(["apps/api", "apps/web"]));
  const qa = world.requests.find((item) => item.role === "qa")?.request;
  expect(qa?.appTools).toEqual([]);
  expect(qa?.prompt).toContain("nie ma polecenia startu");
  expect(world.runs.events(id).some((event) => event.text.includes("nie ma polecenia startu"))).toBe(true);
});

test.each([
  ["build(web)", "developer", 1],
  ["review", "reviewer", 0],
  ["qa", "qa", 0]
] as const)("a server that stops during %s goes on from there", async (place, role, before) => {
  useMonorepo();
  const then = role === "developer" ? changes("good") : accepts();
  world.script[role] = [...Array.from({ length: before }, () => then), held(then).work, then];
  const { id } = ok(await world.engine.start(task(["apps/api", "apps/web"]).id));
  await expect.poll(() => stepsOf(id).at(-1), { timeout: 10_000 }).toBe(`${place}:running`);
  const passed = stepsOf(id).slice(0, -1);
  await world.engine.close();
  world.engine = newEngine();
  await world.engine.recover();
  await world.engine.idle(id);
  expect(stepsOf(id).slice(0, passed.length + 2)).toEqual([...passed, `${place}:interrupted`, `${place}:passed`]);
  expect(details(id).run.status).toBe("waiting-decision");
});

test("a slice works from the approved documents, which arrive in its pull request", async () => {
  useMonorepo();
  world.script.architect = [
    specified(["AC1"]),
    plannedAs([{ acceptance: ["AC1"], modules: ["apps/api", "apps/web"], title: "Greeting" }]),
    () => result()
  ];
  const [slice] = await prepare();
  world.script.developer = [
    (request) => {
      put(request.cwd, "specs/polite-greeting/spec.md", "No criteria at all\n");
      return changes("good")(request);
    },
    changes("good")
  ];
  world.script.reviewer = [accepts({ kind: "test", name: "greets politely", ref: "apps/api/greeting.test.txt" })];
  if (!slice) throw new Error("No slice");
  const id = await start(slice);

  const [first] = world.requests.filter((item) => item.role === "developer");
  expect(first?.request.prompt).toContain("Change apps/api");
  expect(first?.request.prompt).not.toContain("Change apps/web");
  expect(details(id).steps.find((step) => step.kind === "build")?.revertedFiles).toEqual([
    "specs/polite-greeting/spec.md"
  ]);
  await decide(id, "approve");

  const branch = details(id).run.branch;
  const review = sh(world.remote, "show", `${branch}:specs/polite-greeting/review.md`);
  expect(review).toContain("| AC1 | met | test: apps/api/greeting.test.txt (greets politely) |");
  expect(sh(world.remote, "show", `${branch}:specs/polite-greeting/spec.md`)).toContain("- [x] AC1: Behaviour AC1");
  expect(sh(world.remote, "show", `${branch}:specs/polite-greeting/spec.md`)).toContain(`**Branch:** ${branch}`);
  expect(
    sh(world.remote, "ls-tree", "-r", "--name-only", branch)
      .split("\n")
      .filter((file) => file.startsWith("specs/"))
  ).toEqual(
    ["plan.md", "research/analyst.md", "research/surveyor.md", "review.md", "spec.md", "tasks.md"].map(
      (name) => `specs/polite-greeting/${name}`
    )
  );
});

test("a module without a developer or a reviewer is named before anything starts", async () => {
  useMonorepo();
  for (const member of ok(
    world.team.team(ok(world.projects.find(world.task.projectId)), {
      entries: [],
      errors: [],
      sources: [],
      unreadPlugins: []
    })
  )) {
    if (member.settings.role === "developer") ok(world.team.removeMember(member.id));
  }
  const [error] = await world.engine.start(task().id);
  expect(error?.message).toContain("apps/api");
});

test("a slice approved with an open objection is not called ready in its documents or its pull request", async () => {
  useMonorepo();
  world.script.architect = [
    specified(["AC1"]),
    plannedAs([{ acceptance: ["AC1"], modules: ["apps/api"], title: "Greeting" }]),
    () => result()
  ];
  const [slice] = await prepare();
  world.script.developer = [changes("good")];
  world.script.reviewer = [blocking("It greets nobody")];
  if (!slice) throw new Error("No slice");
  const id = await start(slice);
  expect(details(id).run.status).toBe("waiting-decision");
  await decide(id, "approve");

  const review = sh(world.remote, "show", `${details(id).run.branch}:specs/polite-greeting/review.md`);
  expect(review).toContain("**Verdict:** NOT READY");
  expect(review).toContain("| AC1 | unproven |");
  expect(review).toContain("## Blockers\n\n- It greets nobody");
  expect(world.github.opened[0]).toContain("**Blokujące:** It greets nobody");
});

test("the proofs of a slice that skips a criterion stay with the criteria they are about", async () => {
  useMonorepo();
  world.script.architect = [
    specified(["AC1", "AC2", "AC3"]),
    plannedAs([
      { acceptance: ["AC1", "AC3"], modules: ["apps/api"], title: "Greeting" },
      { acceptance: ["AC2"], dependsOn: [1], modules: ["apps/api"], title: "Farewell" }
    ]),
    () => result()
  ];
  const [slice] = await prepare();
  if (!slice) throw new Error("No slice");
  world.script.developer = [changes("good")];
  world.script.reviewer = [
    () =>
      result({
        criteria: [
          {
            criterion: 3,
            evidence: "seen",
            met: true,
            proofs: [{ kind: "test", name: "greets politely", ref: "apps/api/greeting.test.txt" }]
          }
        ]
      })
  ];
  const id = await start(slice);

  expect(details(id).run.task.criteria[1]).toContain("AC3");
  expect(details(id).evidence.map((item) => [item.criterion, item.isValid])).toEqual([[2, true]]);
});
