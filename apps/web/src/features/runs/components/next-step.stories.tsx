import { QueryClientProvider } from "@tanstack/react-query";
import { expect, screen, waitFor } from "storybook/test";
import preview from "#.storybook/preview";
import { withRouter } from "#.storybook/with-router";

import { queryClient } from "~/lib/query-client";
import { run, runDetails, runStep } from "../test/story-data";
import { NextStep } from "./next-step";

/** No story sends an action: they stop where a request would start. */
const meta = preview.meta({
  args: {
    details: runDetails()
  },
  component: NextStep,
  decorators: [
    withRouter,
    (Story) => (
      <QueryClientProvider client={queryClient}>
        <Story />
      </QueryClientProvider>
    )
  ]
});

export const Decision = meta.story({});

Decision.test("Says where approving publishes", async ({ canvas }) => {
  await expect(canvas.getByText(/pull request to main in acme\/store/)).toBeVisible();
  await expect(canvas.getByRole("button", { name: "Approve and publish" })).toBeEnabled();
});

Decision.test("Asks for a note before sending back", async ({ canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: "Send back" }));
  await expect(canvas.getByRole("textbox", { name: "What needs to change" })).toHaveFocus();
  await expect(canvas.getByRole("button", { name: "Send back with the note" })).toBeDisabled();
});

Decision.test("Asks before discarding", async ({ canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: "Discard" }));
  const dialog = await screen.findByRole("alertdialog", { name: "Discard this change?" });
  await waitFor(() => expect(dialog).toBeVisible());
});

export const RedGate = meta.story({
  args: {
    details: runDetails({ canApprove: false })
  }
});

RedGate.test("Does not let a red gate be published", async ({ canvas }) => {
  await expect(canvas.getByRole("alert")).toHaveTextContent("The gate did not pass");
  await expect(canvas.getByRole("button", { name: "Approve and publish" })).toBeDisabled();
});

export const Question = meta.story({
  args: {
    details: runDetails({
      questions: [
        {
          answer: null,
          answeredAt: null,
          askedAt: "2026-03-02T10:00:00.000Z",
          id: "question",
          question: "Should the discount apply to items already on sale?",
          stepId: "build-0-1"
        }
      ],
      run: run({ status: "waiting-answer" })
    })
  }
});

Question.test("Enables sending once there is an answer", async ({ canvas, userEvent }) => {
  const send = canvas.getByRole("button", { name: "Send the answer" });
  await expect(send).toBeDisabled();
  await userEvent.type(canvas.getByRole("textbox", { name: "Answer" }), "Yes");
  await expect(send).toBeEnabled();
});

export const Published = meta.story({
  args: {
    details: runDetails({
      run: run({ ci: "pending", prUrl: "https://github.com/acme/store/pull/7", status: "published" })
    })
  }
});

Published.test("Waits for CI before merging", async ({ canvas }) => {
  await expect(canvas.getByRole("button", { name: "Merge" })).toBeDisabled();
  await expect(canvas.getByRole("link", { name: "Pull request 7" })).toBeVisible();
});

export const Blocked = meta.story({
  args: {
    details: runDetails({
      run: run({ failure: { code: "baseline-red", detail: "1 test failed" }, status: "blocked" })
    })
  }
});

Blocked.test("Offers a retry", async ({ canvas }) => {
  await expect(canvas.getByRole("button", { name: "Retry" })).toBeEnabled();
});

export const Merged = meta.story({
  args: {
    details: runDetails({ run: run({ status: "merged" }) })
  }
});

export const Running = meta.story({
  args: {
    details: runDetails({
      run: run({ status: "running" }),
      steps: [runStep({ memberId: "developer", memberName: "Developer", role: "developer", status: "running" })]
    })
  }
});

Running.test("Says who works on which step", async ({ canvas }) => {
  await expect(canvas.getByText("Build: Developer is working")).toBeVisible();
});

export const WaitingForLimit = meta.story({
  args: {
    details: runDetails({ run: run({ resumeAt: "2026-03-02T15:00:00.000Z", status: "waiting-limit" }) })
  }
});

WaitingForLimit.test("Says when the run goes on by itself", async ({ canvas }) => {
  await expect(canvas.getByRole("heading", { name: "The Claude subscription limit is used up" })).toBeVisible();
  await expect(canvas.getByText(/The run goes on by itself/)).toBeVisible();
  await expect(canvas.getByRole("button", { name: "Try now" })).toBeEnabled();
});

export const WaitingForGithub = meta.story({
  args: {
    details: runDetails({ run: run({ status: "waiting-github" }) })
  }
});

WaitingForGithub.test("Says that the change is kept", async ({ canvas }) => {
  await expect(canvas.getByText(/The change is safe on disk/)).toBeVisible();
});

export const LocalOnlyDecision = meta.story({
  args: {
    details: runDetails({ run: run({ task: { ...run().task, localOnly: true } }) })
  }
});

LocalOnlyDecision.test("Warns that the change itself goes to GitHub", async ({ canvas }) => {
  await expect(canvas.getByRole("alert")).toHaveTextContent("the change itself goes to GitHub");
});

export const WaitingForPlace = meta.story({
  args: {
    details: runDetails({ hold: "project-runs", run: run({ status: "waiting-slot" }) })
  }
});

WaitingForPlace.test("Says what the run waits for", async ({ canvas }) => {
  await expect(canvas.getByRole("heading", { name: /waits for a free place/ })).toBeVisible();
  await expect(canvas.getByText(/as many runs under way as its limit allows/)).toBeVisible();
});

export const Reported = meta.story({
  args: {
    details: runDetails({ run: run({ flow: "repository", status: "reported" }) })
  }
});

Reported.test("Says that nothing was changed", async ({ canvas }) => {
  await expect(canvas.getByText(/changed nothing in the code/)).toBeVisible();
});

const PREPARED = [runStep({ kind: "prepare" }), runStep({ kind: "specification" })];

export const SpecificationReady = meta.story({
  args: {
    details: runDetails({
      run: run({ flow: "feature" }),
      steps: [...PREPARED, runStep({ kind: "spec-approval", status: "waiting" })]
    })
  }
});

SpecificationReady.test("Offers to approve the specification, not to publish", async ({ canvas }) => {
  await expect(canvas.getByRole("heading", { name: "The specification waits for your approval" })).toBeVisible();
  await expect(canvas.getByRole("button", { name: "Approve the specification" })).toBeEnabled();
});

SpecificationReady.test("Says who gets the note", async ({ canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: "Send back" }));
  await expect(canvas.getByText(/The author of the specification gets this note/)).toBeVisible();
});

export const BrokenPlan = meta.story({
  args: {
    details: runDetails({
      canApprove: false,
      run: run({ flow: "feature" }),
      steps: [...PREPARED, runStep({ kind: "plan-approval", status: "waiting" })]
    })
  }
});

BrokenPlan.test("Does not let a plan with errors be approved", async ({ canvas }) => {
  await expect(canvas.getByRole("alert")).toHaveTextContent("The document has errors");
  await expect(canvas.getByRole("button", { name: "Approve the plan" })).toBeDisabled();
});

export const ResearchQuestions = meta.story({
  args: {
    details: runDetails({
      questions: ["Keep the old route?", "Who may see it?"].map((question, index) => ({
        answer: null,
        answeredAt: null,
        askedAt: "2026-03-02T10:00:00.000Z",
        id: String(index),
        question,
        stepId: "questions-0-1"
      })),
      run: run({ flow: "feature", status: "waiting-answer" })
    })
  }
});

ResearchQuestions.test("Asks one question at a time and says how many are left", async ({ canvas }) => {
  await expect(canvas.getByText("Keep the old route?")).toBeVisible();
  await expect(canvas.queryByText("Who may see it?")).not.toBeInTheDocument();
  await expect(canvas.getByText(/2 questions left/)).toBeVisible();
});

export const Researching = meta.story({
  args: {
    details: runDetails({
      run: run({ flow: "feature", status: "running" }),
      steps: ["Code surveyor", "Risk analyst"].map((memberName) =>
        runStep({ kind: "research", memberId: memberName, memberName, part: memberName, status: "running" })
      )
    })
  }
});

Researching.test("Names everyone who works", async ({ canvas }) => {
  await expect(canvas.getByText("Research: Code surveyor and Risk analyst are working")).toBeVisible();
});

export const Planned = meta.story({
  args: {
    details: runDetails({ run: run({ flow: "feature", status: "planned" }) })
  }
});

Planned.test("Leads to the slices", async ({ canvas }) => {
  await expect(canvas.getByRole("link", { name: "See the slices" })).toBeVisible();
});
