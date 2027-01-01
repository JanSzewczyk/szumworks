import type { Task } from "@szumworks/shared/schemas/task";
import { expect, test } from "vitest";

import { doneCount, slicesBefore, slicesOf } from "./slices";

function slice(position: number, patch: Partial<Task> = {}): Task {
  return { dependsOn: [], id: `s${position}`, parentId: "f", position, state: "ready", ...patch } as Task;
}

test("slices of a feature in the order of its plan, and how many are merged", () => {
  const slices = slicesOf("f", [slice(2), slice(1, { state: "done" }), slice(3, { parentId: "other" })]);

  expect(slices.map(({ id }) => id)).toEqual(["s1", "s2"]);
  expect(doneCount(slices)).toBe(1);
});

test("a removed slice holds nothing back", () => {
  const second = slice(2, { dependsOn: ["s1", "gone"] });
  expect(slicesBefore(second, [slice(1), second])).toEqual([1]);
});
