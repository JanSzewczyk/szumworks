import type { Check } from "@szumworks/shared/schemas/check";
import type { GateRun } from "@szumworks/shared/schemas/project";
import type { Task } from "@szumworks/shared/schemas/task";
import { expect, fn } from "storybook/test";
import preview from "#.storybook/preview";
import { withRouter } from "#.storybook/with-router";

import { type Reason, ReasonKind } from "~/utils/attention";
import { activity, gateRun, project, WEEKS } from "../test/story-data";
import { ProjectOverview } from "./project-overview";

function reason(kind: Reason["kind"], subject: string, values: Partial<Reason> = {}): Reason {
  return {
    checkKind: null,
    key: `${kind}:${subject}`,
    kind,
    runId: null,
    subject,
    taskId: null,
    text: subject,
    urgent: false,
    ...values
  };
}

const TASKS = [
  { id: "readme", state: "ready", title: "Describe the templates in the README" },
  { id: "done", state: "done", title: "Something finished" }
] as Array<Task>;

const CHECKS = [{ enabled: true }, { enabled: true }, { enabled: false }] as Array<Check>;

/** A failed gate whose command left a code, as most do. */
function failedGate(): GateRun {
  const run = gateRun("failed", ["passed", "passed", "failed"]);
  return { ...run, steps: run.steps.map((step) => (step.status === "failed" ? { ...step, exitCode: 2 } : step)) };
}

const RELEASE = { tag: "v1.18.3", url: "https://github.com/acme/store/releases/tag/v1.18.3" };

const meta = preview.meta({
  args: {
    activity: activity(),
    checks: CHECKS,
    details: { description: "What GitHub says", homepage: null, release: RELEASE },
    latestRun: gateRun("passed", ["passed", "passed", "passed"]),
    onPointFolder: fn(),
    onSwitchOn: fn(),
    project: project(),
    reasons: [],
    switching: false,
    tasks: TASKS,
    weeks: WEEKS,
    working: []
  },
  component: ProjectOverview,
  decorators: [withRouter]
});

export const NothingWaits = meta.story({});

NothingWaits.test("Shows the history and what GitHub says", async ({ canvas }) => {
  await expect(canvas.getByText("What GitHub says")).toBeVisible();
  await expect(canvas.getByText("66")).toBeVisible();
  await expect(canvas.getByRole("link", { name: "v1.18.3" })).toHaveAttribute("href", RELEASE.url);
  await expect(canvas.getByRole("heading", { name: "Recent events" })).toBeVisible();
  await expect(canvas.getByRole("heading", { name: "Activity" })).toBeVisible();
});

NothingWaits.test("Shows the counts and the open tasks only", async ({ canvas }) => {
  await expect(canvas.queryByRole("heading", { name: "Needs attention" })).not.toBeInTheDocument();
  await expect(canvas.getByRole("link", { name: "2 of 3" })).toHaveAttribute("href", "/projects/store?tab=schedule");
  await expect(canvas.getByRole("link", { name: "Describe the templates in the README" })).toBeVisible();
  await expect(canvas.queryByText("Something finished")).not.toBeInTheDocument();
});

NothingWaits.test("Leads to the tasks and runs of this project", async ({ canvas }) => {
  await expect(canvas.getByRole("link", { name: "Open board" })).toHaveAttribute("href", "/tasks?projectId=store");
  await expect(canvas.getByRole("link", { name: "1" })).toHaveAttribute("href", "/tasks?projectId=store");
  await expect(canvas.getByRole("link", { name: "All runs" })).toHaveAttribute("href", "/runs?projectId=store");
  await expect(canvas.getByRole("link", { name: "Describe the templates in the README" })).toHaveAttribute(
    "href",
    "/tasks?projectId=store&task=readme"
  );
});

export const NeedsAttention = meta.story({
  args: {
    latestRun: failedGate(),
    project: project({ status: "needs-fix" }),
    reasons: [
      reason(ReasonKind.GATE_FAILS, "", { urgent: true }),
      reason(ReasonKind.CHECK_TASK, "Security alerts: 32", { checkKind: "security", taskId: "security" }),
      reason(ReasonKind.CHECK_TASK, "Agent names: 1", { checkKind: "names", taskId: "names" })
    ]
  }
});

NeedsAttention.test("Says what is wrong and leads to it", async ({ canvas }) => {
  await expect(canvas.getByText("The gate fails")).toBeVisible();
  await expect(canvas.getByText("npm run test", { selector: "code" })).toBeVisible();
  await expect(canvas.getByText(/ended with code 2/)).toBeVisible();
  await expect(canvas.queryByText("Urgent")).not.toBeInTheDocument();
  await expect(canvas.getByRole("link", { name: "View gate" })).toBeVisible();
  await expect(canvas.getByRole("link", { name: "Open task" })).toBeVisible();
  await expect(canvas.getByRole("link", { name: "View team" })).toHaveAttribute("href", "/projects/store/team");
});

export const Runs = meta.story({
  args: {
    reasons: [
      reason(ReasonKind.QUESTION, "Template limit", { runId: "1", urgent: true }),
      reason(ReasonKind.SPEC, "Email notifications", { runId: "2" }),
      reason(ReasonKind.PLAN, "Client portal", { runId: "3" }),
      reason(ReasonKind.DECISION, "Form validation", { runId: "4" }),
      reason(ReasonKind.MERGE, "Next.js update", { runId: "5" }),
      reason(ReasonKind.BLOCKED, "Payments migration", { runId: "6" }),
      reason(ReasonKind.STOPPED, "Template tests", { runId: "7" }),
      reason(ReasonKind.CI_FAILED, "Unused components", { runId: "8" }),
      reason(ReasonKind.UNCHECKED, "gh does not answer", { checkKind: "security" })
    ],
    working: [
      {
        currentStep: {
          kind: "build",
          memberId: null,
          memberName: null,
          startedAt: new Date(Date.now() - 270_000).toISOString()
        },
        id: "9",
        status: "running",
        task: { title: "Filter clients by status" }
      },
      { currentStep: null, id: "10", status: "waiting-slot", task: { title: "Export the timeline to PDF" } }
    ] as never
  }
});

Runs.test("Lists what waits and what is under way", async ({ canvas }) => {
  await expect(canvas.getByText("Question from the team")).toBeVisible();
  await expect(canvas.getByText("Urgent")).toBeVisible();
  await expect(canvas.getByRole("link", { name: "Answer" })).toBeVisible();
  await expect(canvas.getByRole("link", { name: "View schedule" })).toHaveAttribute(
    "href",
    "/projects/store?tab=schedule"
  );
  await expect(canvas.getByRole("link", { name: "Filter clients by status" })).toBeVisible();
  await expect(canvas.getByText("for 4 min")).toBeVisible();
  await expect(canvas.getByRole("link", { name: "Export the timeline to PDF" })).toBeVisible();
});

export const FirstGate = meta.story({
  args: {
    latestRun: gateRun("running", ["passed", "running", "pending"]),
    project: project({ status: "unchecked" }),
    tasks: []
  }
});

FirstGate.test("Follows the first gate run", async ({ canvas }) => {
  await expect(canvas.getByText("The first gate is running, command 2 of 3")).toBeVisible();
  await expect(canvas.getByRole("progressbar", { name: "Gate progress" })).toBeVisible();
  await expect(canvas.getByRole("link", { name: "View gate" })).toBeVisible();
});

export const MissingFolder = meta.story({
  args: { project: project({ folderState: "missing" }), reasons: [reason(ReasonKind.NO_FOLDER, "", { urgent: true })] }
});

MissingFolder.test("Asks where the repository is now", async ({ args, canvas, userEvent }) => {
  await expect(canvas.getByText("There is no repository in ~/projects/store")).toBeVisible();
  await userEvent.click(canvas.getByRole("button", { name: "Point to folder" }));
  await expect(args.onPointFolder).toHaveBeenCalledOnce();
});

export const SwitchedOff = meta.story({ args: { project: project({ enabled: false }) } });

SwitchedOff.test("Offers to switch the project on", async ({ args, canvas, userEvent }) => {
  await expect(canvas.getByText("The project is switched off")).toBeVisible();
  await userEvent.click(canvas.getByRole("button", { name: "Switch project on" }));
  await expect(args.onSwitchOn).toHaveBeenCalledOnce();
});

export const Phone = Runs.extend({ globals: { viewport: { value: "mobile1" } } });

export const Described = meta.story({ args: { project: project({ description: "The shop of Acme." }) } });

Described.test("Starts with the project's description", async ({ canvas }) => {
  await expect(canvas.getByText("The shop of Acme.")).toBeVisible();
});

export const OwnDescription = meta.story({ args: { project: project({ description: "My own words" }) } });

OwnDescription.test("Prefers the user's description to GitHub's", async ({ canvas }) => {
  await expect(canvas.getByText("My own words")).toBeVisible();
  await expect(canvas.queryByText("What GitHub says")).not.toBeInTheDocument();
});

export const GitHubSilent = meta.story({ args: { details: undefined } });

GitHubSilent.test("Shows a dash where GitHub has not answered", async ({ canvas }) => {
  await expect(canvas.getByText("–")).toBeVisible();
});

export const NoRelease = meta.story({
  args: { details: { description: null, homepage: null, release: null } }
});

NoRelease.test("Says there is no release", async ({ canvas }) => {
  await expect(canvas.getByText("None")).toBeVisible();
});

export const NoHistory = meta.story({ args: { project: project({ folderState: "missing" }) } });

NoHistory.test("Shows no history without the folder", async ({ canvas }) => {
  await expect(canvas.queryByText("Commits, 3 months")).not.toBeInTheDocument();
  await expect(canvas.queryByRole("heading", { name: "Activity" })).not.toBeInTheDocument();
  await expect(canvas.queryByRole("heading", { name: "Recent events" })).not.toBeInTheDocument();
});
