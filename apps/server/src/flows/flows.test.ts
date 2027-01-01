import type { FlowContent } from "@szumworks/shared/schemas/flow";
import { RunFlow, RunStepKind } from "@szumworks/shared/types/flow";
import { MemberRole } from "@szumworks/shared/types/team";
import { builtInContent } from "@szumworks/shared/utils/flow";
import { inputOf } from "@szumworks/shared/utils/task";
import { expect, test } from "vitest";
import {
  approves,
  decide,
  details,
  held,
  newEngine,
  ok,
  run,
  startWorld,
  walked,
  world,
  writes
} from "#engine/test-world";
import { flowRoutes } from "#flows/routes";

startWorld();

function without(...kinds: Array<RunStepKind>): FlowContent {
  const { maxFixRounds, steps } = builtInContent(RunFlow.TASK);
  return { maxFixRounds, steps: steps.filter(({ kind }) => !kinds.includes(kind)) };
}

function moved(kind: RunStepKind, before: RunStepKind): FlowContent {
  const { steps, ...rest } = without(kind);
  const own = builtInContent(RunFlow.TASK).steps.filter((step) => step.kind === kind);
  const index = steps.findIndex((step) => step.kind === before);
  return { ...rest, steps: [...steps.slice(0, index), ...own, ...steps.slice(index)] };
}

function save(content: FlowContent, basedOn = world.flows.current(RunFlow.TASK)?.version ?? 0) {
  return world.flows.save(RunFlow.TASK, { basedOn, content });
}

test.each([
  ["the user's approval", RunStepKind.DECISION],
  ["the gate", RunStepKind.GATE],
  ["the publishing", RunStepKind.PUBLISH],
  ["the baseline", RunStepKind.BASELINE]
])("%s cannot be taken out", (_, kind) => {
  const [error] = save(without(kind));
  expect(error?.code).toBe("validation");
  expect(world.flows.current(RunFlow.TASK)).toBeNull();
});

test.each([
  ["the decision before the gate", moved(RunStepKind.DECISION, RunStepKind.GATE)],
  ["publishing before the decision", moved(RunStepKind.PUBLISH, RunStepKind.DECISION)],
  ["the review before the gate", moved(RunStepKind.REVIEW, RunStepKind.GATE)],
  ["the review after the decision", moved(RunStepKind.REVIEW, RunStepKind.PUBLISH)],
  ["the tests after the gate", moved(RunStepKind.TESTS, RunStepKind.DECISION)]
])("%s is refused", (_, content) => {
  expect(save(content)[0]?.code).toBe("validation");
});

test("a role that can write may not judge, and the gate cannot be made advice", () => {
  const content = without();
  const roles = content.steps.map((step) =>
    step.kind === RunStepKind.REVIEW ? { ...step, role: MemberRole.DEVELOPER } : step
  );
  expect(save({ ...content, steps: roles })[0]?.code).toBe("validation");
  const gates = content.steps.map((step) => (step.kind === RunStepKind.GATE ? { ...step, isBlocking: true } : step));
  expect(save({ ...content, steps: gates })[0]?.code).toBe("validation");
});

test("a flow that only reports cannot be changed", () => {
  const content = builtInContent(RunFlow.TRIAGE);
  expect(world.flows.save(RunFlow.TRIAGE, { basedOn: 0, content })[0]?.code).toBe("validation");
});

test("every version is kept, an old one can be restored and a stale edit is refused", () => {
  ok(save(without(RunStepKind.TESTS)));
  ok(save({ ...without(), maxFixRounds: 0 }));
  expect(save(without(), 1)[0]?.code).toBe("already-exists");

  const restored = ok(world.flows.restore(RunFlow.TASK, 1));
  expect(restored.versions.map(({ version }) => version)).toEqual([3, 2, 1, 0]);
  expect(restored.versions[0]?.content).toEqual(without(RunStepKind.TESTS));

  ok(world.flows.restore(RunFlow.TASK, 0));
  expect(ok(world.flows.list()).find(({ flow }) => flow === RunFlow.TASK)?.versions[0]?.content).toEqual(without());
});

test("the routes refuse what the page would not send", async () => {
  const app = flowRoutes({ flows: world.flows });
  function put(flow: string, body: unknown): Response | Promise<Response> {
    return app.request(`/api/flows/${flow}`, {
      body: JSON.stringify(body),
      headers: { "content-type": "application/json" },
      method: "PUT"
    });
  }
  expect((await put("task", { basedOn: 0, content: without(RunStepKind.DECISION) })).status).toBe(422);
  expect((await put("nothing", { basedOn: 0, content: without() })).status).toBe(404);
  expect((await put("task", { basedOn: 0, content: without(RunStepKind.TESTS) })).status).toBe(200);
});

test("a run keeps the flow it started with, after a restart too", async () => {
  const build = held(writes("app/a.txt", "good morning\n"));
  world.script.developer = [build.work, writes("app/a.txt", "good morning\n")];
  const { id } = ok(await world.engine.start(world.task.id));
  ok(save(without(RunStepKind.TESTS, RunStepKind.REVIEW)));
  await expect.poll(() => walked(id).at(-1)).toBe("build:running");
  await world.engine.close();
  world.engine = newEngine();
  await world.engine.recover();
  await world.engine.idle(id);
  expect(details(id).run.flowPlan).toBeNull();
  expect(walked(id).map((step) => step.split(":")[0])).toEqual(expect.arrayContaining(["tests", "review"]));
});

test("a run without the optional steps still passes the gate and waits for the user", async () => {
  ok(save(without(RunStepKind.TESTS, RunStepKind.REVIEW)));
  world.script.developer = [writes("app/a.txt", "good morning\n")];
  const id = await run();
  expect(walked(id)).toEqual(["prepare:passed", "baseline:passed", "build:passed", "gate:passed", "decision:waiting"]);
  expect(details(id).run.status).toBe("waiting-decision");
  await decide(id, "approve");
  expect(details(id).run.status).toBe("published");
});

test("the tests can come first, written by the developer", async () => {
  const content = moved(RunStepKind.TESTS, RunStepKind.BUILD);
  const steps = content.steps.map((step) =>
    step.kind === RunStepKind.TESTS ? { ...step, role: MemberRole.DEVELOPER } : step
  );
  ok(save({ ...content, steps }));
  world.script.developer = [
    writes("app/greeting.test.txt", "greets politely\n"),
    writes("app/a.txt", "good morning\n")
  ];
  const id = await run();
  expect(walked(id).slice(0, 5)).toEqual([
    "prepare:passed",
    "baseline:passed",
    "tests:passed",
    "build:passed",
    "gate:passed"
  ]);
  const [tests, build] = world.requests.map(({ request }) => request.prompt);
  expect(tests).toContain("Nothing of this task is implemented yet");
  expect(build).toContain("already written and committed");
});

test("a verdict made advice does not send the change back, and its findings stay", async () => {
  const content = without();
  const steps = content.steps.map((step) => (step.kind === RunStepKind.REVIEW ? { ...step, isBlocking: false } : step));
  ok(save({ ...content, steps }));
  world.script.developer = [writes("app/a.txt", "good morning\n")];
  world.script.reviewer = [
    () => {
      const end = approves({} as never);
      const output = {
        ...(end as { output: object }).output,
        findings: [{ file: "app/a.txt", line: 1, severity: "blocking", text: "Too short" }]
      };
      return { kind: "result", output };
    }
  ];
  const id = await run();
  expect(walked(id)).not.toContain("fixes1:passed");
  expect(details(id).run.status).toBe("waiting-decision");
  expect(
    details(id)
      .steps.flatMap((step) => step.result?.findings ?? [])
      .map(({ text }) => text)
  ).toContain("Too short");
});

test("the number of repairs comes from the flow", async () => {
  ok(save({ ...without(), maxFixRounds: 0 }));
  world.script.developer = [writes("app/a.txt", "BUG\n")];
  const id = await run();
  expect(walked(id)).not.toContainEqual(expect.stringContaining("fixes"));
  expect(details(id).canApprove).toBe(false);
});

test("a changed flow is another configuration, and the built-in one saved again is not", async () => {
  async function configOfRun(): Promise<string | null | undefined> {
    world.script.developer = [writes("app/a.txt", `good morning ${world.requests.length}\n`)];
    const id = await run();
    await decide(id, "discard", "no");
    ok(world.tasks.update(world.task.id, { ...inputOf(world.task), state: "ready" }));
    return world.runs.find(id)?.configVersionId;
  }
  const builtIn = await configOfRun();
  ok(save(without(RunStepKind.TESTS)));
  const changed = await configOfRun();
  ok(world.flows.restore(RunFlow.TASK, 0));
  const again = await configOfRun();
  expect(changed).not.toBe(builtIn);
  expect(again).toBe(builtIn);
});
