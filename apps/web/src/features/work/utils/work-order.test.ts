import type { WorkItem } from "@szumworks/shared/schemas/work";
import { describe, expect, test } from "vitest";

import { workItem } from "~/test/work-story-data";
import { isMovable, moveWork, orderKeys, unpinWork } from "./work-order";

function row(key: string, values: Partial<WorkItem> = {}): WorkItem {
  return workItem({ key, ...values });
}

/** Keys from the top, a pinned one with a star. */
function shown(work: Array<WorkItem>): string {
  return work.map(({ isPinned, key }) => (isPinned ? `${key}*` : key)).join(" ");
}

const PINNED = { isPinned: true };
const RUN = row("run", { runId: "run", state: "working" });
const SLOT = row("slot", { runId: "slot", runStatus: "waiting-slot" });
const HELD = row("held", { isPinned: true, state: "on-hold" });
const PLANNED = row("planned", { state: "planned" });

describe("moving work in the queue", () => {
  test.each([
    ["up to the top", 2, 0, "c* a b d"],
    ["up to the middle", 3, 1, "a* d* b c"],
    ["down", 0, 2, "b* c* a* d"],
    ["down to the end", 0, 3, "b* c* d* a*"]
  ])("%s fixes everything down to the new place", (_, from, to, expected) => {
    expect(shown(moveWork([row("a"), row("b"), row("c"), row("d")], from, to))).toBe(expected);
  });

  test("keeps the pins below the new place", () => {
    const work = [row("a", PINNED), row("b", PINNED), row("c", PINNED), row("d")];
    expect(shown(moveWork(work, 3, 0))).toBe("d* a* b* c*");
    expect(shown(moveWork(work, 0, 1))).toBe("b* a* c* d");
  });

  test("leaves all other work where it is", () => {
    const work = [RUN, SLOT, row("a"), row("b"), HELD, PLANNED];
    expect(shown(moveWork(work, 1, 0))).toBe("run slot b* a held* planned");
  });
});

test("only work that waits and has not begun can be moved", () => {
  expect([RUN, SLOT, row("a"), HELD, PLANNED].map(isMovable)).toEqual([false, false, true, false, false]);
});

test("one pin goes away, or all of them, and nothing moves", () => {
  const work = [row("a", PINNED), row("b", PINNED), row("c"), HELD];
  expect(shown(unpinWork(work, "a"))).toBe("a b* c held*");
  expect(shown(unpinWork(work))).toBe("a b c held");
});

test("the saved order has the fixed work on hold too, after the queue", () => {
  expect(orderKeys([RUN, row("a", PINNED), row("b"), HELD, PLANNED])).toEqual(["a", "held"]);
  expect(orderKeys(unpinWork([row("a", PINNED), HELD]))).toEqual([]);
});
