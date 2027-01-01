import type { Task } from "@szumworks/shared";
import { criteriaFrom } from "@szumworks/shared";
import { expect, test } from "vitest";

import { matches, NO_FILTERS } from "./task-values.ts";

test("reads one criterion per line without list markers", () => {
  expect(criteriaFrom("- pierwsze\n\n* [x] drugie\n  trzecie - z myślnikiem\n-5 stopni")).toEqual([
    "pierwsze",
    "drugie",
    "trzecie - z myślnikiem",
    "-5 stopni"
  ]);
});

test("shows a task of the whole project under every module", () => {
  const task = { modulePaths: [], projectId: "p" } as unknown as Task;

  expect(matches(task, { ...NO_FILTERS, modulePath: "apps/a", projectId: "p" })).toBe(true);
  expect(matches(task, { ...NO_FILTERS, projectId: "other" })).toBe(false);
});
