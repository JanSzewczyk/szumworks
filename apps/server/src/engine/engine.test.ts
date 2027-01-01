import { rmSync } from "node:fs";
import path from "node:path";
import { MemberRole } from "@szumworks/shared/types/team";
import { expect, test } from "vitest";
import {
  approves,
  CATALOG,
  details,
  ok,
  put,
  result,
  run,
  startWorld,
  type Work,
  walked,
  world,
  writes
} from "#engine/test-world";

startWorld();

const objects: Work = () =>
  result({ findings: [{ file: "app/a.txt", line: 1, severity: "blocking", text: "Wrong greeting" }] });

test("a broken change stops at the gate whatever the agent says, and is never offered for approval", async () => {
  world.script.developer = [1, 2, 3].map((n) => writes("app/a.txt", `BUG ${n}\n`, { notes: "All checks pass" }));
  const id = await run();

  expect(walked(id).slice(4)).toEqual([
    "gate:failed",
    "fixes1:passed",
    "gate1:failed",
    "fixes2:passed",
    "gate2:failed",
    "decision2:waiting"
  ]);
  expect(details(id).canApprove).toBe(false);
  expect(
    (await world.engine.decide(id, { kind: "approve", openedAt: new Date().toISOString(), reason: "" }))[0]?.code
  ).toBe("validation");
  expect(world.requests.some(({ role }) => role === "reviewer")).toBe(false);
  expect(world.requests.at(-1)?.request.prompt).toContain("sh check.sh");
});

test("the reviewer's objection goes back to the developer, without the developer's notes reaching the reviewer", async () => {
  world.script.developer = [
    writes("app/a.txt", "good morning\n", { notes: "Trust me" }),
    writes("app/a.txt", "good evening\n")
  ];
  world.script.reviewer = [objects, approves];
  const id = await run();

  expect(walked(id).slice(4)).toEqual([
    "gate:passed",
    "review:failed",
    "fixes1:passed",
    "gate1:passed",
    "review1:passed",
    "decision1:waiting"
  ]);
  const prompts = world.requests.map(({ request, role }) => ({ prompt: request.prompt, role }));
  expect(prompts.findLast(({ role }) => role === "developer")?.prompt).toContain("Wrong greeting");
  expect(prompts.find(({ role }) => role === "reviewer")?.prompt).not.toContain("Trust me");
  expect(details(id).notes).toMatchObject([{ round: 0, text: "Wrong greeting" }]);
});

test("changes outside the module, in protected files and by the reviewer are taken back", async () => {
  world.script.developer = [
    (request) => {
      put(request.cwd, "check.sh", "true\n");
      put(request.cwd, ".github/workflows/ci.yml", "on: push\n");
      put(request.cwd, "app/.env", "A=1\n");
      return writes("app/a.txt", "good morning\n")(request);
    }
  ];
  world.script.reviewer = [writes("app/a.txt", "mine\n")];
  const id = await run();
  const { steps } = details(id);

  expect(steps.find((step) => step.kind === "build")).toMatchObject({
    changedFiles: ["app/a.txt"],
    revertedFiles: [".github/workflows/ci.yml", "app/.env", "check.sh"]
  });
  expect(steps.find((step) => step.kind === "review")).toMatchObject({
    changedFiles: [],
    revertedFiles: ["app/a.txt"]
  });
  expect(ok(await world.engine.diff(id)).map((file) => file.path)).toEqual(["app/a.txt"]);
});

test("the tester may leave a red test but not touch the product", async () => {
  world.script.tester = [
    (request) => {
      put(request.cwd, "app/a.txt", "changed by the tester\n");
      return writes("app/a.test.txt", "BUG\n")(request);
    },
    () => result()
  ];
  world.script.developer = [
    writes("app/a.txt", "good morning\n"),
    (request) => {
      rmSync(path.join(request.cwd, "app/a.test.txt"));
      return result();
    }
  ];
  const id = await run();

  expect(details(id).steps.find((step) => step.kind === "tests")).toMatchObject({
    changedFiles: ["app/a.test.txt"],
    revertedFiles: ["app/a.txt"]
  });
  expect(walked(id).slice(4, 7)).toEqual(["gate:failed", "fixes1:passed", "gate1:passed"]);
});

test("a build that changed nothing is not passed on", async () => {
  world.script.developer = [() => result({ notes: "Already done" })];
  const id = await run();

  expect(details(id).run.failure).toEqual({ code: "no-changes", detail: "Already done" });
});

test.each([
  ["not ready", () => world.tasks.move(world.task.id, "idea")],
  [
    "without a reviewer",
    () => {
      const project = ok(world.projects.find(world.task.projectId));
      const reviewer = ok(world.team.team(project, CATALOG)).find(
        (member) => member.settings.role === MemberRole.REVIEWER
      );
      ok(world.team.removeMember(reviewer?.id ?? ""));
    }
  ]
])("a task %s does not start", async (_name, change) => {
  change();
  expect((await world.engine.start(world.task.id))[0]?.code).toBe("validation");
});
