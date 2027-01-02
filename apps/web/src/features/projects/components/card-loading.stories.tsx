import { expect } from "storybook/test";
import preview from "#.storybook/preview";

import { CardLoading } from "./card-loading";

const meta = preview.meta({
  args: { error: null, failed: "The settings could not be read" },
  component: CardLoading
});

export const Loading = meta.story({});

Loading.test("Shows no error while the data is on its way", async ({ canvas }) => {
  await expect(canvas.queryByRole("alert")).not.toBeInTheDocument();
});

export const Failed = meta.story({ args: { error: new Error("The server does not answer.") } });

Failed.test("Says what could not be read and why", async ({ canvas }) => {
  const alert = canvas.getByRole("alert");
  await expect(alert).toHaveTextContent("The settings could not be read");
  await expect(alert).toHaveTextContent("The server does not answer.");
});
