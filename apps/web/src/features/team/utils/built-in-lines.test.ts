import type { RunSummary } from "@szumworks/shared/schemas/run";
import { expect, test } from "vitest";

import type { ForemanWork } from "~/features/factory";
import type { GuardOverview } from "~/features/guard";
import { foremanLine, guardLine } from "./built-in-lines";

const NOW = new Date("2027-01-02T10:00:00.000Z");
const running = { status: "running" } as RunSummary;
const asking = { status: "waiting-answer" } as RunSummary;
const limited = { status: "waiting-limit" } as RunSummary;
const held = {} as ForemanWork["held"][number];

function work(values: Partial<ForemanWork> = {}): ForemanWork {
  return { active: [], free: 2, held: [], queued: 0, ...values };
}

test.each([
  [work(), true, "Nic nie czeka", null],
  [
    work({ active: [running, running], held: [held], queued: 5 }),
    true,
    "2 pracują, 5 w kolejce, 1 wstrzymane",
    "working"
  ],
  [work({ active: [running, asking] }), true, "1 pracuje, 1 czeka na Ciebie", "working"],
  [work({ active: [asking] }), true, "1 czeka na Ciebie", "user"],
  [work({ active: [limited], queued: 1 }), true, "1 czeka na limit, 1 w kolejce", null],
  [work({ held: [held, held] }), true, "2 wstrzymane", null],
  [work(), false, "Nic nie czeka", "off"],
  [work({ queued: 6 }), false, "Nic nie ruszy samo, czeka 6 prac", "off"],
  [work({ active: [running], queued: 6 }), false, "1 pracuje, 6 w kolejce", "off"]
])("the line of the foreman %#", (state, isOn, line, mark) => {
  const result = foremanLine(state, isOn);

  expect([result.line, result.mark?.kind ?? null]).toEqual([line, mark]);
});

function guard(values: Partial<GuardOverview> = {}): GuardOverview {
  return { guarded: [], idle: null, nextRunAt: null, problems: [], queued: 0, running: 0, ...values };
}

const problem = {} as GuardOverview["problems"][number];

test.each([
  [guard({ idle: "no-projects" }), "Zacznie, gdy dodasz projekt", null],
  [guard({ idle: "checks-off" }), "Nic nie sprawdza", null],
  [guard({ idle: "projects-off" }), "Nic nie sprawdza", null],
  [guard(), "Nic nie czeka", null],
  [guard({ nextRunAt: "2027-01-05T10:00:00.000Z" }), "Następna kontrola: 5 sty", null],
  [guard({ nextRunAt: "2027-01-02T09:59:00.000Z" }), "Następna kontrola: wkrótce", null],
  [guard({ queued: 3, running: 2 }), "2 kontrole trwają, 3 w kolejce", { kind: "working" }],
  [guard({ problems: [problem, problem], running: 1 }), "1 kontrola trwa", { kind: "problem", text: "2 problemy" }]
])("the line of the guard %#", (overview, line, mark) => {
  expect(guardLine(overview, NOW)).toEqual({ line, mark });
});
