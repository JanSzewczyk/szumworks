import { existsSync } from "node:fs";
import path from "node:path";
import { expect, test } from "vitest";
import {
  decide,
  details,
  newEngine,
  ok,
  put,
  result,
  run,
  startWorld,
  taskState,
  walked,
  world,
  writes
} from "#engine/test-world";

startWorld();

test("a question waits for the user and the answer goes on with the same session and its changes", async () => {
  world.script.developer = [
    (request) => {
      put(request.cwd, "app/a.txt", "good morning\n");
      return result({ question: "Morning or evening?", status: "question" });
    },
    () => result()
  ];
  const id = await run();
  const [question] = details(id).questions;

  expect(details(id).run.status).toBe("waiting-answer");
  expect(ok(world.engine.list())[0]?.question).toBe("Morning or evening?");
  ok(world.engine.answer(id, { answer: "Morning", questionId: question?.id ?? "" }));
  await world.engine.idle(id);

  const resumed = world.requests[1]?.request;
  expect(resumed?.resume).toMatchObject({ sessionId: "session-1", spent: { turns: 1 } });
  expect(resumed?.prompt).toContain("Morning or evening?");
  expect(walked(id).filter((step) => step.startsWith("build"))).toEqual(["build:passed"]);
  expect(details(id).steps.find((step) => step.kind === "build")).toMatchObject({
    changedFiles: ["app/a.txt"],
    turns: 2
  });
});

test("a used-up subscription limit waits for its renewal and then goes on", async () => {
  const resetsAt = new Date(world.time + 3_600_000);
  world.script.developer = [() => ({ kind: "usage-limit", resetsAt }), writes("app/a.txt", "good morning\n")];
  const id = await run();
  expect(details(id).run).toMatchObject({ failure: null, status: "waiting-limit" });

  await world.engine.tick();
  expect(details(id).run.status).toBe("waiting-limit");
  world.time += 3_700_000;
  await world.engine.tick();
  await world.engine.idle(id);
  expect(details(id).run.status).toBe("waiting-decision");
  expect(world.requests[1]?.request.resume?.sessionId).toBe("session-1");
});

test.each([
  ["turns", "turn-limit"],
  ["cost", "cost-limit"],
  ["time", "time-limit"]
] as const)("the %s limit blocks the run with a retry from the saved commit", async (limit, code) => {
  world.script.developer = [
    (request) => {
      put(request.cwd, "app/half.txt", "half\n");
      return { kind: "limit", limit };
    },
    writes("app/a.txt", "good morning\n")
  ];
  const id = await run();
  expect(details(id).run).toMatchObject({ failure: { code }, status: "blocked" });
  expect(taskState()).toBe("blocked");

  ok(world.engine.retry(id));
  await world.engine.idle(id);
  expect(walked(id).slice(2, 4)).toEqual(["build:failed", "build:passed"]);
  expect(ok(await world.engine.diff(id)).map((file) => file.path)).toEqual(["app/a.txt"]);
});

test("a server that stops in the middle of a step starts that step again and repeats nothing before it", async () => {
  const started = Promise.withResolvers<void>();
  world.script.developer = [
    (request) => {
      put(request.cwd, "app/half.txt", "half\n");
      started.resolve();
      return new Promise((resolve) => request.signal.addEventListener("abort", () => resolve({ kind: "stopped" })));
    },
    writes("app/a.txt", "good morning\n")
  ];
  const { id } = ok(await world.engine.start(world.task.id));
  await started.promise;
  await world.engine.close();
  expect(details(id).run.status).toBe("running");

  world.engine = newEngine();
  await world.engine.recover();
  await world.engine.idle(id);
  expect(walked(id).slice(0, 4)).toEqual(["prepare:passed", "baseline:passed", "build:interrupted", "build:passed"]);
  expect(details(id).steps[3]?.attempt).toBe(2);
  expect(ok(await world.engine.diff(id)).map((file) => file.path)).toEqual(["app/a.txt"]);
});

test("after a crash the saved steps decide, also when the run's own record is older", async () => {
  const id = await run();
  const { headCommit, baseCommit } = details(id).run;
  const [last] = world.runs.steps(id).reverse();
  world.runs.updateStep(last?.id ?? "", { kind: "review", status: "running" });
  world.runs.update(id, { headCommit: baseCommit, status: "running" });

  world.engine = newEngine();
  await world.engine.recover();
  await world.engine.idle(id);
  expect(walked(id).slice(-3)).toEqual(["review:interrupted", "review:passed", "decision:waiting"]);
  expect(details(id).run.headCommit).toBe(headCommit);
});

test("stopping ends the session and keeps the run for a retry", async () => {
  const started = Promise.withResolvers<void>();
  world.script.developer = [
    (request) => {
      started.resolve();
      return new Promise((resolve) => request.signal.addEventListener("abort", () => resolve({ kind: "stopped" })));
    },
    writes("app/a.txt", "good morning\n")
  ];
  const { id } = ok(await world.engine.start(world.task.id));
  await started.promise;
  expect(ok(await world.engine.stop(id)).status).toBe("stopped");
  expect(walked(id).at(-1)).toBe("build:interrupted");
  expect(world.tasks.remove(world.task.id)[0]?.code).toBe("already-exists");

  ok(world.engine.retry(id));
  await world.engine.idle(id);
  expect(details(id).run.status).toBe("waiting-decision");
  await decide(id, "discard", "Not needed");
  expect(taskState()).toBe("idea");
  expect(existsSync(path.join(world.storage.worktreesDir, `run-${id}`))).toBe(false);
  expect(details(id).decisions).toMatchObject([{ kind: "discard", reason: "Not needed" }]);
});

test("a result that does not fit is asked for once more, then blocks", async () => {
  world.script.developer = [() => ({ kind: "result", output: { status: "done" } })];
  const id = await run();

  expect(details(id).run.failure?.code).toBe("invalid-result");
  expect(world.requests).toHaveLength(2);
});
