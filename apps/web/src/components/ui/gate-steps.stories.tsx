import { expect, fn } from "storybook/test";
import preview from "#.storybook/preview";

import { gateStep } from "~/test/gate-step";

import { GateSteps } from "./gate-steps";

const meta = preview.meta({
  args: {
    steps: [gateStep(), gateStep({ command: "npm run lint", durationMs: 800 })]
  },
  component: GateSteps
});

export const Passed = meta.story({});

Passed.test("Says where the commands ran and how each ended", async ({ args, canvas }) => {
  await expect(canvas.getByRole("list", { name: "whole repository" })).toBeVisible();
  await expect(canvas.getAllByRole("listitem")).toHaveLength(args.steps.length);
  await expect(canvas.getAllByRole("img", { name: "OK" })).toHaveLength(args.steps.length);
});

export const Grouped = meta.story({
  args: {
    moduleName: () => "web",
    prepareCommand: "npm ci",
    steps: [
      gateStep({ command: "npm ci" }),
      gateStep({ command: "npm run check" }),
      gateStep({ command: "npm run test", cwd: "apps/web", module: "apps/web" })
    ]
  }
});

Grouped.test("Sets apart the preparation, the repository and each module", async ({ canvas }) => {
  await expect(canvas.getByRole("list", { name: /Preparation/ })).toHaveTextContent("npm ci");
  await expect(canvas.getByRole("list", { name: "whole repository" })).toHaveTextContent("npm run check");
  await expect(canvas.getByRole("list", { name: "web apps/web" })).toHaveTextContent("npm run test");
});

export const Failed = meta.story({
  args: {
    steps: [
      gateStep({ exitCode: 1, module: "apps/web", output: "1 test failed", status: "failed" }),
      gateStep({ command: "npm run build", durationMs: null, exitCode: null, status: "skipped" })
    ]
  }
});

Failed.test("Keeps the output folded, with the exit code above it", async ({ canvas, userEvent }) => {
  await expect(canvas.getByText("skipped")).toBeVisible();
  await expect(canvas.queryByText("1 test failed")).not.toBeInTheDocument();
  await userEvent.click(canvas.getByRole("button", { name: "Output of npm test" }));
  await expect(await canvas.findByText("1 test failed")).toBeVisible();
  await expect(canvas.getByText("Exit code 1, whole output")).toBeVisible();
  await expect(canvas.queryByRole("button", { name: "Show whole output" })).not.toBeInTheDocument();
});

const LONG = Array.from({ length: 40 }, (_, index) => `line ${index + 1}`).join("\n");

export const FailedOpen = meta.story({
  args: {
    openFailed: true,
    steps: [
      gateStep({ output: "fine" }),
      gateStep({ command: "npm run lint", exitCode: 1, output: LONG, status: "failed" })
    ]
  }
});

FailedOpen.test(
  "Shows the end of the failed output at once, and the whole on demand",
  async ({ canvas, userEvent }) => {
    await expect(canvas.getByText("Exit code 1, end of the output")).toBeVisible();
    await expect(canvas.getByText(/line 40$/)).toBeVisible();
    await expect(canvas.queryByText(/^line 1 line 2 /)).not.toBeInTheDocument();
    await expect(canvas.queryByText("fine")).not.toBeInTheDocument();

    await userEvent.click(canvas.getByRole("button", { name: "Show whole output" }));
    await expect(canvas.getByText(/^line 1 line 2 /)).toBeVisible();
    await expect(canvas.getByText("Exit code 1, whole output")).toBeVisible();
  }
);

FailedOpen.test("Copies the whole output", async ({ canvas, userEvent }) => {
  const writeText = fn(() => Promise.resolve());
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });

  await userEvent.click(canvas.getByRole("button", { name: "Copy" }));

  await expect(writeText).toHaveBeenCalledWith(LONG);
});

export const FailedSilently = meta.story({
  args: { steps: [gateStep({ durationMs: 800, exitCode: 2, status: "failed" })] }
});

FailedSilently.test("Keeps the exit code in the row without an output", async ({ canvas }) => {
  await expect(canvas.getByText("800 ms, exit code 2")).toBeVisible();
});

export const Running = meta.story({
  args: {
    steps: [
      gateStep({
        durationMs: null,
        exitCode: null,
        startedAt: new Date(Date.now() - 65_000).toISOString(),
        status: "running"
      }),
      gateStep({ command: "npm run build", durationMs: null, exitCode: null, status: "pending" })
    ]
  }
});

Running.test("Marks the command under way and the one that waits", async ({ canvas }) => {
  await expect(canvas.getByRole("status", { name: "Running" })).toBeVisible();
  await expect(canvas.getByText(/^1 min/)).toBeVisible();
  await expect(canvas.getByText("waiting")).toBeVisible();
});
