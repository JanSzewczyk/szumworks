import { Input } from "@szum-tech/design-system";
import { expect } from "storybook/test";
import preview from "#.storybook/preview";

import { FieldRow } from "./field-row.tsx";

const meta = preview.meta({
  args: {
    children: <Input id="profile-name" />,
    controlId: "profile-name",
    description: "Shown at the bottom of the menu.",
    label: "Profile name"
  },
  component: FieldRow
});

export const WithDescription = meta.story({});

WithDescription.test("The label names the control", async ({ canvas }) => {
  await expect(canvas.getByRole("textbox", { name: "Profile name" })).toBeVisible();
  await expect(canvas.getByText("Shown at the bottom of the menu.")).toBeVisible();
  await expect(canvas.queryByRole("alert")).not.toBeInTheDocument();
});

export const Invalid = meta.story({
  args: {
    error: { message: "Enter a name." }
  }
});

Invalid.test("Announces the error", async ({ canvas }) => {
  await expect(canvas.getByRole("alert")).toHaveTextContent("Enter a name.");
});
