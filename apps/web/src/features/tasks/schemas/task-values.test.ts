import type { Task } from "@szumworks/shared/schemas/task";
import { criteriaFrom } from "@szumworks/shared/utils/task-criteria";
import { expect, test } from "vitest";

import { matches, NO_FILTERS, newTask, taskResolver, toFields } from "./task-values";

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

test("asks for criteria once work can start, and for a title", async () => {
  const resolve = taskResolver([]);
  function check(state: "idea" | "ready", title: string) {
    const fields = { ...toFields(newTask("p1")), state, title };
    return resolve(fields, undefined, { fields: {}, shouldUseNativeValidation: false });
  }

  expect(Object.keys((await check("ready", "")).errors)).toEqual(["title", "criteria"]);
  expect((await check("idea", "Zadanie")).errors).toEqual({});
});

test("a feature starts without criteria, because its specification brings them", async () => {
  const fields = { ...toFields(newTask("p1")), kind: "feature" as const, state: "ready" as const, title: "Filtry" };
  const { errors } = await taskResolver([])(fields, undefined, { fields: {}, shouldUseNativeValidation: false });

  expect(errors).toEqual({});
});
