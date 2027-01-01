import { QueryClientProvider } from "@tanstack/react-query";
import { expect, screen, waitFor } from "storybook/test";
import preview from "#.storybook/preview";

import { queryClient } from "~/api/queries";

import { NextStep } from "./next-step";
import { run, runDetails } from "./story-data";

/** No story sends an action: they stop where a request would start. */
const meta = preview.meta({
  args: {
    details: runDetails()
  },
  component: NextStep,
  decorators: [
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
