import { RunStatus } from "@szumworks/shared/types/run";
import { expect, test } from "vitest";
import {
  addFeature,
  asks,
  found,
  MODULES,
  mergeRun,
  plannedAs,
  prepare,
  specified,
  start,
  stepsOf,
  useMonorepo
} from "#engine/feature-world";
import { decide, details, held, newEngine, ok, openProject, result, sh, startWorld, world } from "#engine/test-world";

startWorld();

function document(id: string, name: string): string {
  return details(id).documents.find((item) => item.name === name)?.content ?? "";
}

function promptsTo(role: string): Array<string> {
  return world.requests.filter((item) => item.role === role).map((item) => item.request.prompt);
}

function stateOf(taskId: string): string | undefined {
  return world.tasks.find(taskId)?.state;
}

test("an idea becomes an approved plan and its slices, with the order decided by the engine", async () => {
  useMonorepo();
  const feature = addFeature();
  const id = await start(feature);

  expect(stepsOf(id)).toEqual(["prepare:passed", "specification:passed", "spec-approval:waiting"]);
  expect(details(id)).toMatchObject({ canApprove: true, run: { status: "waiting-decision" } });
  expect(document(id, "spec.md")).toContain("- [ ] AC1: Behaviour AC1 — verified by a test");

  await decide(id, "approve");
  expect(world.tasks.find(feature.id)?.criteria).toEqual(["AC1: Behaviour AC1", "AC2: Behaviour AC2"]);
  expect(stepsOf(id).slice(3)).toEqual([
    "research:passed",
    "research:passed",
    "questions:passed",
    "plan:passed",
    "plan-review:passed",
    "plan-approval:waiting"
  ]);
  expect(world.tasks.slices(feature.id)).toEqual([]);

  await decide(id, "approve");
  expect(details(id).run.status).toBe(RunStatus.PLANNED);
  const [slice, ...others] = world.tasks.slices(feature.id);
  expect(others).toEqual([]);
  expect(slice).toMatchObject({
    criteria: ["AC1: Behaviour AC1", "AC2: Behaviour AC2"],
    kind: "slice",
    modulePaths: ["apps/api", "packages/client", "apps/web"],
    state: "ready",
    title: "Greeting"
  });
  expect(stateOf(feature.id)).toBe("doing");
  expect(sh(world.repo, "status", "--porcelain")).toBe("");
});

test("questions are asked one at a time, and the answers stay with the specification", async () => {
  useMonorepo();
  world.script.architect = [asks("Which greeting?"), asks("In which language?"), specified()];
  const id = await start(addFeature());
  for (const answer of ["Good morning", "English"]) {
    expect(details(id).run.status).toBe("waiting-answer");
    const question = details(id).questions.find((item) => item.answer === null);
    ok(world.engine.answer(id, { answer, questionId: question?.id ?? "" }));
    await world.engine.idle(id);
  }
  expect(details(id).run.status).toBe("waiting-decision");
  expect(stepsOf(id)).toEqual(["prepare:passed", "specification:passed", "spec-approval:waiting"]);
});

test("a specification sent back is written again with the user's note and approved anew", async () => {
  useMonorepo();
  world.script.architect = [specified(["AC1"]), specified(["AC1", "AC2"])];
  const id = await start(addFeature());
  await decide(id, "send-back", "Say what happens at night.");

  expect(stepsOf(id).slice(2)).toEqual(["spec-approval:failed", "specification1:passed", "spec-approval1:waiting"]);
  expect(promptsTo("architect")[1]).toContain("Say what happens at night.");
  expect(promptsTo("architect")[1]).toContain("AC1: Behaviour AC1");
  expect(details(id).documents).toMatchObject([{ name: "spec.md", version: 2 }]);
  expect(world.specs.find(details(id).run.taskId)?.specApprovedAt).toBeNull();
});

test("a specification without criteria goes back to its author with the reason", async () => {
  useMonorepo();
  world.script.architect = [specified([]), specified()];
  const id = await start(addFeature());

  expect(stepsOf(id).slice(1)).toEqual(["specification:failed", "specification1:passed", "spec-approval1:waiting"]);
  expect(promptsTo("architect")[1]).toContain("Specyfikacja nie ma żadnego kryterium");
});

test("the run waits until every question of the research is answered", async () => {
  useMonorepo();
  world.script.researcher = [found(["Keep the old greeting?", "Who may change it?"]), found()];
  const id = await start(addFeature());
  await decide(id, "approve");
  const open = details(id).questions;
  expect(open.map((item) => item.question)).toEqual(["Keep the old greeting?", "Who may change it?"]);

  ok(world.engine.answer(id, { answer: "No", questionId: open[0]?.id ?? "" }));
  await world.engine.idle(id);
  expect(details(id).run.status).toBe("waiting-answer");
  ok(world.engine.answer(id, { answer: "Admins", questionId: open[1]?.id ?? "" }));
  await world.engine.idle(id);

  expect(details(id).run.status).toBe("waiting-decision");
  expect(document(id, "spec.md")).toContain("Who may change it? Admins (decided by the user)");
  expect(promptsTo("architect")[1]).toContain("Who may change it? Admins");
});

test("research that could not be done is named in its document and does not stop the feature", async () => {
  useMonorepo();
  world.script.researcher = [found([], { notes: "No shell here.", status: "blocked" }), found()];
  const id = await start(addFeature());
  await decide(id, "approve");

  expect(details(id).run.status).toBe("waiting-decision");
  const research = details(id).documents.filter(({ name }) => name.startsWith("research/"));
  expect(research.map(({ content }) => content).join("\n")).toContain("Tego nie udało się zbadać: No shell here.");
  expect(promptsTo("architect")[1]).toContain("No shell here.");
});

test.each([
  ["names an unknown module", [{ modules: ["apps/mobile"], title: "Greeting" }], "apps/mobile"],
  [
    "goes round in a circle",
    [
      { dependsOn: [2], modules: ["apps/api"], title: "One" },
      { dependsOn: [1], modules: ["apps/web"], title: "Two" }
    ],
    "1 → 2 → 1"
  ],
  ["leaves a criterion out", [{ acceptance: ["AC1"], modules: ["apps/api"], title: "Greeting" }], "AC2"],
  ["has nothing in it", [], "nie ma części"]
])("a plan that %s is refused with the reason and never offered for approval", async (_, slices, reason) => {
  useMonorepo();
  world.script.architect = [specified(), plannedAs(slices)];
  const id = await start(addFeature());
  await decide(id, "approve");

  const plans = details(id).steps.filter((step) => step.kind === "plan");
  expect(plans.map((step) => step.status)).toEqual(["failed", "failed", "failed"]);
  expect(plans[0]?.result?.findings[0]?.text).toContain(reason);
  expect(promptsTo("architect")[2]).toContain(reason);
  expect(details(id)).toMatchObject({ canApprove: false, run: { status: "waiting-decision" } });
  const [error] = await world.engine.decide(id, {
    kind: "approve",
    openedAt: new Date(world.time).toISOString(),
    reason: ""
  });
  expect(error?.message).toContain("Dokument ma błędy");
});

test("the plan's reviewer and then the user send it back, each with what they found", async () => {
  useMonorepo();
  const slices = [{ modules: ["apps/api"], title: "Greeting" }];
  const finding = { file: null, line: null, severity: "blocking" as const, text: "No contract for errors" };
  world.script.architect = [
    specified(),
    plannedAs(slices, "First"),
    () => result({ findings: [finding] }),
    plannedAs(slices, "Second"),
    () => result(),
    plannedAs(slices, "Third"),
    () => result()
  ];
  const id = await start(addFeature());
  await decide(id, "approve");
  expect(promptsTo("architect")[3]).toContain("No contract for errors");
  expect(document(id, "plan.md")).toContain("Second");

  await decide(id, "send-back", "Too big.");
  expect(promptsTo("architect")[5]).toContain("Too big.");
  expect(document(id, "plan.md")).toContain("Third");
  expect(details(id).run.status).toBe("waiting-decision");
});

test("a decision about a version that is no longer shown is refused", async () => {
  useMonorepo();
  const id = await start(addFeature());
  const stepId = details(id).steps.at(-1)?.id ?? "";
  await decide(id, "approve");
  const [error] = await world.engine.decide(id, {
    kind: "approve",
    openedAt: new Date(world.time).toISOString(),
    reason: "",
    stepId
  });
  expect(error?.message).toContain("nowa wersja");
  expect(details(id).run.status).toBe("waiting-decision");
});

test.each([
  ["specification", "architect", 0],
  ["research", "researcher", 1],
  ["plan", "architect", 1],
  ["plan-review", "architect", 2]
] as const)(
  "a server that stops during %s starts that step again and repeats nothing before it",
  async (kind, role, approvals) => {
    useMonorepo();
    const index = { plan: 1, "plan-review": 2, research: 0, specification: 0 }[kind];
    const [waits] = world.script[role].slice(index);
    const { work } = held(waits ?? (() => result()));
    world.script[role].splice(index, 1, work, ...(waits ? [waits] : []));
    const { id } = ok(await world.engine.start(addFeature().id));
    if (approvals > 0) {
      await world.engine.idle(id);
      ok(await world.engine.decide(id, { kind: "approve", openedAt: new Date(world.time).toISOString(), reason: "" }));
    }
    await expect.poll(() => stepsOf(id).at(-1)).toContain(`${kind}:running`);
    const before = stepsOf(id).filter((step) => step.endsWith(":passed"));
    await world.engine.close();
    expect(stepsOf(id).at(-1)).toBe(`${kind}:interrupted`);

    world.engine = newEngine();
    await world.engine.recover();
    await world.engine.idle(id);
    expect(details(id).run.status).toBe("waiting-decision");
    for (const step of before) expect(stepsOf(id).filter((item) => item === step).length).toBeGreaterThan(0);
    const passed = details(id).steps.filter((step) => step.kind === kind && step.status === "passed");
    expect(passed).toHaveLength(kind === "research" ? 2 : 1);
  }
);

test("stopping the parallel research ends both sessions, and a retry does what was missing", async () => {
  useMonorepo();
  world.script.researcher = [found(), held(found()).work, found()];
  const id = await start(addFeature());
  ok(await world.engine.decide(id, { kind: "approve", openedAt: new Date(world.time).toISOString(), reason: "" }));
  await expect.poll(() => stepsOf(id).filter((step) => step === "research:passed")).toHaveLength(1);
  ok(await world.engine.stop(id));
  expect(new Set(stepsOf(id).slice(3))).toEqual(new Set(["research:interrupted", "research:passed"]));

  ok(world.engine.retry(id));
  await world.engine.idle(id);
  expect(details(id).run.status).toBe("waiting-decision");
  const research = details(id).steps.filter((step) => step.kind === "research");
  expect(research).toHaveLength(3);
  expect(new Set(research.filter((step) => step.status === "passed").map((step) => step.memberName)).size).toBe(2);
});

test("research that meets the subscription limit goes on after it without repeating the rest", async () => {
  useMonorepo();
  const resetsAt = new Date(world.time + 3_600_000);
  world.script.researcher = [() => ({ kind: "usage-limit", resetsAt }), found()];
  const id = await start(addFeature());
  await decide(id, "approve");
  expect(details(id).run.status).toBe("waiting-limit");
  world.time += 3_700_000;
  await world.engine.tick();
  await world.engine.idle(id);
  expect(stepsOf(id).filter((step) => step.startsWith("research"))).toEqual(["research:passed", "research:passed"]);
});

test("a feature that waits for the user holds no place, and the next part waits for one", async () => {
  useMonorepo();
  openProject();
  const id = await start(addFeature());
  world.script.architect = [specified()];
  const another = await start(addFeature("Another"));
  expect(details(another).run.status).toBe("waiting-decision");

  world.script.architect = [held(specified()).work];
  ok(await world.engine.start(addFeature("Third").id));
  ok(await world.engine.decide(id, { kind: "approve", openedAt: new Date(world.time).toISOString(), reason: "" }));
  expect(details(id)).toMatchObject({ hold: "project-runs", run: { status: "waiting-slot" } });
});

test("the foreman never begins a feature, and builds its slices one after another once the plan is approved", async () => {
  useMonorepo();
  openProject();
  world.script.architect = [
    specified(),
    plannedAs([
      { acceptance: ["AC1"], modules: ["apps/api"], title: "First" },
      { acceptance: ["AC2"], dependsOn: [1], modules: ["apps/web"], title: "Second" }
    ]),
    () => result()
  ];
  ok(world.tasks.remove(world.task.id));
  const feature = addFeature();
  ok(world.foreman.switchTo(true));
  await world.foreman.look();
  expect(ok(world.engine.list())).toEqual([]);

  const [first, second] = await prepare(feature);
  expect(ok(world.foreman.state()).waiting.map((item) => item.reason)).toEqual([null, "slice"]);
  await world.foreman.look();
  const [run] = ok(world.engine.list()).filter((item) => item.status !== "planned");
  expect(run?.taskId).toBe(first?.id);
  await world.engine.idle(run?.id ?? "");
  await world.foreman.look();
  expect(ok(world.engine.list()).filter((item) => item.taskId === second?.id)).toEqual([]);
  const [error] = await world.engine.start(second?.id ?? "");
  expect(error?.message).toContain("czeka, aż wejdą części przed nią");

  await decide(run?.id ?? "", "approve");
  await mergeRun(run?.id ?? "");
  expect(stateOf(feature.id)).toBe("doing");
  await world.foreman.look();
  const next = ok(world.engine.list()).find((item) => item.taskId === second?.id);
  await world.engine.idle(next?.id ?? "");
  await decide(next?.id ?? "", "approve");
  await mergeRun(next?.id ?? "");

  expect(new Set(Object.values(world.github.pulls)).size).toBe(2);
  expect(stateOf(feature.id)).toBe("done");
  const spec = sh(world.remote, "show", "main:specs/polite-greeting/spec.md");
  expect(spec).toContain("**Status:** done");
  expect(sh(world.remote, "show", "main:specs/polite-greeting/tasks.md").match(/status: done/g)).toHaveLength(2);
});

test("a slice cannot be made by hand, moved to other modules or built after its feature is gone", async () => {
  useMonorepo();
  const feature = addFeature();
  const [slice] = await prepare(feature);
  if (!slice) throw new Error("No slice");
  const { checkKind, createdAt, dependsOn, id, parentId, parts, position, updatedAt, ...input } = slice;
  expect(world.tasks.create(input)[0]?.message).toContain("tylko z zatwierdzonego planu");
  expect(world.tasks.update(id, { ...input, modulePaths: [MODULES[0] ?? ""] })[0]?.message).toContain(
    "zatwierdzonego planu"
  );
  ok(world.tasks.update(id, { ...input, priority: "high" }));
  expect((await world.engine.start(feature.id))[0]).not.toBeNull();
});
