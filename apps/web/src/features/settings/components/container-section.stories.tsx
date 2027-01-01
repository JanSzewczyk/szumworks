import { DEFAULT_CONTAINER_SETTINGS } from "@szumworks/shared/constants/container";
import { expect, fn } from "storybook/test";
import preview from "#.storybook/preview";

import { ContainerSettingsView } from "./container-section";

const meta = preview.meta({
  args: {
    onSave: fn(),
    pending: false,
    state: { docker: { isReady: true, reason: "" }, image: "node", settings: DEFAULT_CONTAINER_SETTINGS }
  },
  component: ContainerSettingsView
});

export const Ready = meta.story({});

Ready.test("Refuses an address that is no name", async ({ args, canvas, userEvent }) => {
  const hosts = canvas.getByRole("textbox", { name: "Allowed addresses" });
  await userEvent.type(hosts, "127.0.0.1");
  await userEvent.click(canvas.getByRole("button", { name: "Save container" }));
  await expect(await canvas.findByRole("alert")).toBeVisible();
  await expect(args.onSave).not.toHaveBeenCalled();
  await userEvent.clear(hosts);
  await userEvent.type(hosts, "registry.npmjs.org");
  await userEvent.click(canvas.getByRole("button", { name: "Save container" }));
  await expect(args.onSave).toHaveBeenCalledWith(
    { ...DEFAULT_CONTAINER_SETTINGS, hosts: ["registry.npmjs.org"] },
    expect.anything()
  );
});

export const WithoutDocker = meta.story({
  args: {
    state: {
      docker: { isReady: false, reason: "Cannot connect to the Docker daemon. Is the docker daemon running?" },
      image: "node",
      settings: DEFAULT_CONTAINER_SETTINGS
    }
  }
});
