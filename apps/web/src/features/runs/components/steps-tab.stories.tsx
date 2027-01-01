import { expect } from "storybook/test";
import preview from "#.storybook/preview";
import { run, runEvent, runStep, STEPS } from "../test/story-data";
import { StepsTab } from "./steps-tab";

const meta = preview.meta({
  args: {
    log: [runEvent({ stepId: "review-0-1", text: "The tests pass." })],
    run: run(),
    steps: STEPS
  },
  component: StepsTab
});

export const Reviewed = meta.story({});

Reviewed.test("Opens the latest step with its log", async ({ canvas }) => {
  await expect(canvas.getByRole("heading", { level: 2, name: "Review" })).toBeVisible();
  await expect(canvas.getByText("The tests pass.")).toBeVisible();
});

Reviewed.test("Shows the step the user picks", async ({ canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("tab", { name: /^Build/ }));
  await expect(canvas.getByRole("heading", { level: 2, name: "Build" })).toBeVisible();
});

export const Blocked = meta.story({
  args: {
    log: [],
    steps: [
      ...STEPS.slice(0, 2),
      runStep({
        failure: { code: "agent-failed", detail: "Cannot find module 'left-pad'" },
        memberId: "developer",
        memberName: "Developer",
        role: "developer",
        status: "failed"
      })
    ]
  }
});

Blocked.test("Says why the step failed", async ({ canvas }) => {
  await expect(canvas.getByRole("alert")).toHaveTextContent("Cannot find module 'left-pad'");
});

const MODULES = ["packages/client", "apps/web"];

export const AcrossModules = meta.story({
  args: {
    log: [],
    run: run({ flow: "modules", modulePaths: MODULES }),
    steps: [
      runStep({ kind: "prepare" }),
      runStep({ kind: "baseline" }),
      runStep({ kind: "build", modulePath: "packages/client" }),
      runStep({ kind: "module-gate", modulePath: "packages/client", status: "failed" })
    ]
  }
});

AcrossModules.test("Keeps the later module waiting while the first one fails", async ({ canvas }) => {
  await expect(canvas.getByRole("heading", { level: 2, name: "Module gate" })).toBeVisible();
  await expect(canvas.getByRole("tab", { name: /^Build packages\/client Done/ })).toBeEnabled();
  await expect(canvas.getByRole("tab", { name: /^Build apps\/web Not yet/ })).toBeDisabled();
});

export const Research = meta.story({
  args: {
    log: [],
    run: run({ flow: "feature" }),
    steps: [
      runStep({ kind: "prepare" }),
      runStep({ kind: "specification" }),
      runStep({ kind: "spec-approval" }),
      runStep({ kind: "research", memberId: "a", memberName: "Code surveyor", part: "a" }),
      runStep({ kind: "research", memberId: "b", memberName: "Risk analyst", part: "b", status: "running" })
    ]
  }
});

Research.test("Shows every researcher under one step", async ({ canvas }) => {
  await expect(canvas.getByRole("tab", { name: /Research Running/ })).toBeVisible();
  await expect(canvas.getByRole("heading", { level: 3, name: "Code surveyor" })).toBeVisible();
  await expect(canvas.getByRole("heading", { level: 3, name: "Risk analyst" })).toBeVisible();
});
