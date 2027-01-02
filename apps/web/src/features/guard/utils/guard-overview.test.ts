import { expect, test } from "vitest";

import { check, project } from "../test/story-data";
import { guardOverview } from "./guard-overview";

const EARLIER = "2027-01-02T10:00:00.000Z";
const LATER = "2027-01-02T12:00:00.000Z";

test("guards a project that is on and has a check on", () => {
  const projects = [project("store"), project("shop"), project("blog", { enabled: false })];
  const checks = [
    check("ci", { lastRunAt: EARLIER, outcome: "ok" }),
    check("gate", { lastRunAt: LATER, outcome: "ok" }),
    check("names", { enabled: false }),
    check("ci", { enabled: false, projectId: "shop" }),
    check("ci", { projectId: "blog" })
  ];

  expect(guardOverview(projects, checks).guarded).toEqual([
    { enabled: 2, id: "store", lastRunAt: LATER, name: "store", outcome: "ok", problems: 0, total: 3 }
  ]);
});

test("gives a project its worst result", () => {
  const projects = [project("store"), project("shop"), project("blog")];
  const checks = [
    check("ci", { outcome: "unknown" }),
    check("gate", { outcome: "problem" }),
    check("names", { outcome: "ok" }),
    check("ci", { outcome: "unknown", projectId: "shop" }),
    check("names", { outcome: "ok", projectId: "shop" }),
    check("ci", { projectId: "blog" })
  ];

  expect(guardOverview(projects, checks).guarded.map(({ outcome, problems }) => [outcome, problems])).toEqual([
    ["problem", 1],
    ["unknown", 0],
    [null, 0]
  ]);
});

test("puts the problems with the highest priority first and leaves out old results", () => {
  const projects = [project("store"), project("shop"), project("blog", { enabled: false })];
  const checks = [
    check("names", { outcome: "problem" }),
    check("dependabot", { outcome: "problem" }),
    check("security", { enabled: false, outcome: "problem" }),
    check("ci", { outcome: "problem", projectId: "shop" }),
    check("ci", { outcome: "problem", projectId: "blog" })
  ];
  const { problems } = guardOverview(projects, checks);

  expect(problems.map(({ check: { kind }, projectName }) => [kind, projectName])).toEqual([
    ["ci", "shop"],
    ["dependabot", "store"],
    ["names", "store"]
  ]);
});

test("tells the checks that wait for their turn from those under way", () => {
  const checks = [
    check("ci", { running: true, runningSince: EARLIER }),
    check("security", { running: true }),
    check("names", { enabled: false, running: true }),
    check("gate")
  ];

  expect(guardOverview([project("store")], checks)).toMatchObject({ queued: 2, running: 1 });
});

test("plans the earliest check that is not under way", () => {
  const checks = [
    check("ci", { nextRunAt: EARLIER, running: true }),
    check("gate", { nextRunAt: LATER }),
    check("names", { enabled: false, nextRunAt: EARLIER })
  ];

  expect(guardOverview([project("store")], checks).nextRunAt).toBe(LATER);
  expect(guardOverview([project("store")], [check("ci")]).nextRunAt).toBeNull();
});

test("says why nothing is checked", () => {
  const off = project("store", { enabled: false });

  expect(guardOverview([], []).idle).toBe("no-projects");
  expect(guardOverview([project("store")], [check("ci", { enabled: false })]).idle).toBe("checks-off");
  expect(guardOverview([off], [check("ci")]).idle).toBe("projects-off");
  expect(guardOverview([project("store")], [check("ci")]).idle).toBeNull();
});
