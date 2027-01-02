import { expect } from "storybook/test";
import preview from "#.storybook/preview";
import { withRouter } from "#.storybook/with-router";

import { BuiltInSection } from "./built-in-section";

const meta = preview.meta({ component: BuiltInSection, decorators: [withRouter] });

export const Default = meta.story({});

Default.test("Leads to the configuration of the foreman", async ({ canvas }) => {
  await expect(canvas.getByRole("link", { name: "Configuration of the Foreman" })).toHaveAttribute(
    "href",
    "/team/foreman?tab=config"
  );
});

Default.test("Leads to the configuration of the guard", async ({ canvas }) => {
  await expect(canvas.getByRole("link", { name: "Configuration of the Guard" })).toHaveAttribute(
    "href",
    "/team/guard?tab=config"
  );
});
