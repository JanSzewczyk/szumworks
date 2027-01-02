import { DEFAULT_CONTAINER_SETTINGS } from "@szumworks/shared/constants/container";
import { expect, fn } from "storybook/test";
import preview from "#.storybook/preview";

import { ContainerForm } from "./container-form";

const meta = preview.meta({
  args: {
    onSave: fn(async () => undefined),
    state: { docker: { isReady: true, reason: "" }, image: "node", settings: DEFAULT_CONTAINER_SETTINGS }
  },
  component: ContainerForm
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
  await expect(args.onSave).toHaveBeenCalledWith({ ...DEFAULT_CONTAINER_SETTINGS, hosts: ["registry.npmjs.org"] });
});

Ready.test("Saves the switch beside the heading with the rest", async ({ args, canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("switch", { name: "Use a container" }));
  await expect(args.onSave).not.toHaveBeenCalled();
  await userEvent.click(canvas.getByRole("button", { name: "Save container" }));
  await expect(args.onSave).toHaveBeenCalledWith({
    ...DEFAULT_CONTAINER_SETTINGS,
    isEnabled: !DEFAULT_CONTAINER_SETTINGS.isEnabled
  });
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

WithoutDocker.test("Says why", async ({ canvas }) => {
  await expect(canvas.getByText("Not running")).toBeVisible();
  await expect(canvas.getByText(/Cannot connect to the Docker daemon/)).toBeVisible();
});

export const NotSaved = meta.story({
  args: {
    onSave: fn(async () => {
      throw new Error("The server does not respond");
    })
  }
});

NotSaved.test("Says why and keeps what was typed", async ({ canvas, userEvent }) => {
  const hosts = canvas.getByRole("textbox", { name: "Allowed addresses" });
  await userEvent.type(hosts, "registry.npmjs.org");
  await userEvent.click(canvas.getByRole("button", { name: "Save container" }));
  await expect(await canvas.findByRole("alert")).toHaveTextContent("The server does not respond");
  await expect(hosts).toHaveValue("registry.npmjs.org");
});
