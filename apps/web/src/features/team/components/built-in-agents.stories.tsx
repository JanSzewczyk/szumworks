import type { Project } from "@szumworks/shared/schemas/project";
import type { RunSummary } from "@szumworks/shared/schemas/run";
import { expect } from "storybook/test";
import preview from "#.storybook/preview";
import { withRouter } from "#.storybook/with-router";

import type { ForemanWork } from "~/features/factory";
import type { GuardOverview } from "~/features/guard";
import { BuiltInAgents } from "./built-in-agents";

/** Only what the rows read. */
const PROJECTS = ["store", "blog"].map((name) => ({ enabled: true, id: name, name })) as Array<Project>;
const RUN = { status: "running" } as RunSummary;
const PROBLEM = {} as GuardOverview["problems"][number];
const GUARDED = { name: "store" } as GuardOverview["guarded"][number];

const WORK: ForemanWork = { active: [RUN, RUN], free: 0, held: [], queued: 4 };
const GUARD: GuardOverview = {
  guarded: [GUARDED],
  idle: null,
  nextRunAt: null,
  problems: [PROBLEM, PROBLEM],
  queued: 3,
  running: 2
};

const meta = preview.meta({
  args: {
    factory: { enabled: true },
    guard: GUARD,
    now: new Date("2027-01-02T10:00:00Z"),
    projects: PROJECTS,
    work: WORK
  },
  component: BuiltInAgents,
  decorators: [withRouter]
});

export const AtWork = meta.story({});

AtWork.test("Says what each of them does and leads to its page", async ({ canvas }) => {
  await expect(canvas.getByRole("row", { name: /^Foreman/ })).toHaveTextContent(
    /2 working, 4 in the queue.*Hands out work.*store and 1 other.*Working/
  );
  await expect(canvas.getByRole("row", { name: /^Project Guard/ })).toHaveTextContent(
    /2 checks running, 3 in the queue.*store.*2 problems/
  );
  await expect(canvas.getByRole("link", { name: "Foreman" })).toHaveAttribute("href", "/team/foreman");
});

export const FactoryOff = meta.story({
  args: { factory: { enabled: false }, work: { active: [], free: 0, held: [], queued: 6 } }
});

FactoryOff.test("Says that nothing starts by itself", async ({ canvas }) => {
  await expect(canvas.getByRole("row", { name: /^Foreman/ })).toHaveTextContent(
    /Nothing starts by itself, 6 waiting.*Off/
  );
});

export const WithoutProjects = meta.story({
  args: {
    factory: { enabled: false },
    guard: { ...GUARD, guarded: [], idle: "no-projects", problems: [], queued: 0, running: 0 },
    projects: [],
    work: { active: [], free: 0, held: [], queued: 0 }
  }
});

WithoutProjects.test("Stays on the list", async ({ canvas }) => {
  await expect(canvas.getByRole("row", { name: /^Foreman/ })).toHaveTextContent(/Nothing is waiting.*None.*Off/);
  await expect(canvas.getByRole("row", { name: /^Project Guard/ })).toHaveTextContent(
    /Starts when you add a project.*None$/
  );
});
