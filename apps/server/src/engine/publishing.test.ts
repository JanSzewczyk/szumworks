import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { CiState, RunStatus } from "@szumworks/shared/types/run";
import { inputOf } from "@szumworks/shared/utils/task";
import { expect, test } from "vitest";
import { decide, details, ok, run, sh, startWorld, taskState, walked, world, writes } from "#engine/test-world";

startWorld();

test("a task goes from the button to a merged pull request, and the user's checkout stays as it was", async () => {
  const before = sh(world.repo, "status", "--porcelain", "--branch");
  const id = await run();

  expect(walked(id)).toEqual([
    "prepare:passed",
    "baseline:passed",
    "build:passed",
    "tests:passed",
    "gate:passed",
    "review:passed",
    "decision:waiting"
  ]);
  expect(details(id)).toMatchObject({ canApprove: true, run: { costUsd: 0.1 * 3, status: "waiting-decision" } });
  expect(ok(await world.engine.diff(id))).toMatchObject([{ additions: 1, deletions: 1, path: "app/a.txt" }]);
  expect(taskState()).toBe("review");

  await decide(id, "approve");
  const { branch, baseCommit } = details(id).run;
  expect(details(id).run).toMatchObject({ ci: "pending", prUrl: "https://github.com/acme/shop/pull/1" });
  expect(sh(world.remote, "rev-list", "--count", `${baseCommit}..${branch}`)).toBe("1");
  expect(sh(world.remote, "show", `${branch}:app/a.txt`)).toBe("good morning");
  expect((await world.engine.merge(id))[0]?.message).toBeDefined();

  world.github.ci = CiState.PASSED;
  expect(ok(await world.engine.merge(id)).status).toBe("merged");
  expect(taskState()).toBe("done");
  expect(existsSync(path.join(world.storage.worktreesDir, `run-${id}`))).toBe(false);
  expect(sh(world.repo, "branch", "--list", "szumworks/*")).toBe("");
  expect(sh(world.repo, "status", "--porcelain", "--branch")).toBe(before);
  expect(ok(await world.engine.diff(id))).toHaveLength(1);
});

test("a missing plugin stops the run before it starts and is named", async () => {
  world.missing = ["engineering-rules"];
  const [error] = await world.engine.start(world.task.id);

  expect(error?.message).toContain("engineering-rules");
  expect(ok(world.engine.list())).toEqual([]);
  expect(taskState()).toBe("ready");
});

test("a red starting point stops the run before any agent", async () => {
  writeFileSync(path.join(world.repo, "app/a.txt"), "BUG\n");
  sh(world.repo, "commit", "--quiet", "-am", "break");
  sh(world.repo, "push", "--quiet", "origin", "main");
  const id = await run();

  expect(details(id).run).toMatchObject({ failure: { code: "baseline-red" }, status: "blocked" });
  expect(world.requests).toEqual([]);
});

test("GitHub being away only delays publishing", async () => {
  const id = await run();
  world.github.isDown = true;
  await decide(id, "approve");
  expect(details(id).run.status).toBe("waiting-github");

  world.github.isDown = false;
  world.time += 10 * 60_000;
  await world.engine.tick();
  await world.engine.idle(id);
  expect(details(id).run.status).toBe("published");
  expect(walked(id).filter((step) => step.startsWith("publish"))).toEqual(["publish:waiting"]);
});

test("a change sent back after publishing becomes a second commit on the same branch", async () => {
  const id = await run();
  await decide(id, "approve");
  world.script.developer = [writes("app/a.txt", "good evening\n")];
  await decide(id, "send-back", "Say good evening");
  expect(world.requests.findLast(({ role }) => role === "developer")?.request.prompt).toContain("Say good evening");
  expect(walked(id).slice(-4)).toEqual(["fixes1:passed", "gate1:passed", "review1:passed", "decision1:waiting"]);

  await decide(id, "approve");
  const { baseCommit, branch, status } = details(id).run;
  expect(status).toBe("published");
  expect(sh(world.remote, "rev-list", "--count", `${baseCommit}..${branch}`)).toBe("2");
  expect(sh(world.remote, "show", `${branch}:app/a.txt`)).toBe("good evening");
});

test("a pull request merged on GitHub finishes the run", async () => {
  const id = await run();
  await decide(id, "approve");
  world.github.state = "merged";
  await world.engine.tick();

  expect(details(id).run.status).toBe("merged");
  expect(taskState()).toBe("done");
});

test("nothing secret reaches the prompts, the environment, the log or the pull request", async () => {
  world.script.developer = [
    (request) => {
      request.onEvent({ id: "1", input: { command: "echo s3cret-value" }, tool: "Bash", type: "tool-start" });
      request.onEvent({ id: "1", isError: false, output: "s3cret-value", type: "tool-end" });
      return writes("app/a.txt", "good morning\n", { notes: "s3cret-value" })(request);
    }
  ];
  const id = await run();
  await decide(id, "approve");

  const seen = JSON.stringify([
    details(id),
    world.runs.events(id),
    world.github.opened,
    world.requests.map(({ request }) => [request.env, request.instructions, request.prompt])
  ]);
  expect(seen).not.toContain("s3cret-value");
  expect(world.requests[0]?.request.env).toMatchObject({ GIT_TERMINAL_PROMPT: "0" });
});

test("a task kept on this machine gives nothing away in its pull request", async () => {
  const input = inputOf(world.task);
  ok(world.tasks.update(world.task.id, { ...input, localOnly: true }));
  const id = await run();
  await decide(id, "approve");

  expect(world.github.opened.join()).not.toMatch(/Polite|greeting/);
  expect(sh(world.remote, "log", "-1", "--format=%B", details(id).run.branch)).not.toMatch(/Polite/);
});

test("a second run of the same task is refused", async () => {
  const [first, second] = await Promise.all([world.engine.start(world.task.id), world.engine.start(world.task.id)]);

  expect(first[0]).toBeNull();
  expect(second[0]?.code).toBe("already-exists");
  await world.engine.idle(first[1]?.id ?? "");
  expect(readFileSync(path.join(world.repo, "app/a.txt"), "utf8")).toBe("hello\n");
});

test("the runs of one project are listed even when newer ones of another fill the whole list", async () => {
  const id = await run();
  const [listed] = ok(world.engine.list());
  const row = world.runs.find(id);
  if (!row || !listed) throw new Error("The run is missing");
  world.time += 1000;
  for (let index = 0; index <= 100; index += 1) {
    world.runs.create({ ...row, projectId: "other", status: RunStatus.DISCARDED });
  }

  expect(ok(world.engine.list()).filter((item) => item.status === RunStatus.DISCARDED)).toHaveLength(100);
  expect(ok(world.engine.list(listed.projectId)).map((item) => item.id)).toEqual([id]);
  expect(ok(world.engine.list("other"))).toHaveLength(100);
});
