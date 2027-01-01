import { expect, fn, screen } from "storybook/test";
import preview from "#.storybook/preview";
import { withRouter } from "#.storybook/with-router";
import { evalCase } from "../test/story-data";
import { CasesTable } from "./cases-table";

const meta = preview.meta({
  args: {
    cases: [evalCase(), evalCase({ id: "blind", set: "development", state: "blind" })],
    onRemove: fn(),
    onSetChange: fn()
  },
  component: CasesTable,
  decorators: [withRouter]
});

export const Cases = meta.story({});

Cases.test("Says why a case cannot be used", async ({ canvas }) => {
  await expect(canvas.getByText("The hidden tests pass without the change.")).toBeVisible();
});

Cases.test("Removes a case only after a confirmation", async ({ args, canvas, userEvent }) => {
  await userEvent.click(canvas.getAllByRole("button", { name: "Remove" })[0] as HTMLElement);
  await expect(args.onRemove).not.toHaveBeenCalled();
  await userEvent.click((await screen.findAllByRole("button", { name: "Remove" })).at(-1) as HTMLElement);
  await expect(args.onRemove).toHaveBeenCalledWith("case");
});

Cases.test("Moves a case to the other set", async ({ args, canvas, userEvent }) => {
  await userEvent.click(canvas.getAllByRole("combobox", { name: "Set of Add tax" })[0] as HTMLElement);
  await userEvent.click(await screen.findByRole("option", { name: "Development" }));
  await expect(args.onSetChange).toHaveBeenCalledWith("case", "development");
});

export const None = meta.story({ args: { cases: [] } });
