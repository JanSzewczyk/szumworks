import { expect, test } from "vitest";

import { projectNames } from "./project-names";

test("names a project once when several of its members use the template", () => {
  const usedIn = [
    { memberId: "m1", projectId: "p1", projectName: "studio" },
    { memberId: "m2", projectId: "p2", projectName: "api" },
    { memberId: "m3", projectId: "p1", projectName: "studio" }
  ];

  expect(projectNames({ usedIn })).toEqual(["studio", "api"]);
});

test("names nothing when nobody uses the template", () => {
  expect(projectNames({ usedIn: [] })).toEqual([]);
});
