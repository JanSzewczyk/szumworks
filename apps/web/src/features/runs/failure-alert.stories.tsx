import { expect } from "storybook/test";
import preview from "#.storybook/preview";

import { FailureAlert } from "./failure-alert";

const meta = preview.meta({
  args: {
    failure: { code: "agent-failed", detail: "Cannot find module 'left-pad'" }
  },
  component: FailureAlert
});

export const WithDetail = meta.story({});

WithDetail.test("Names the reason and quotes the tool", async ({ args, canvas }) => {
  const alert = canvas.getByRole("alert");
  await expect(alert).toHaveTextContent("The agent ended with an error");
  await expect(alert).toHaveTextContent(args.failure.detail);
});

export const WithoutDetail = meta.story({
  args: {
    failure: { code: "signed-out", detail: "" }
  }
});

WithoutDetail.test("Shows the reason alone", async ({ canvas }) => {
  await expect(canvas.getByRole("alert")).toHaveTextContent("Claude Code is not signed in");
});
