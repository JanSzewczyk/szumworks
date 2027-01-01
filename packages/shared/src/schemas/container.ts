import { MAX_HOSTS } from "@szumworks/shared/constants/container";
import i18next from "i18next";
import { z } from "zod";

const hourError = { error: () => i18next.t("validation:hour") };

const HourSchema = z.number(hourError).int(hourError).min(0, hourError).max(23, hourError);

/** A name, never an address or a pattern: what it stands for is looked up and checked at every connection. */
const HostSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,61}[a-z0-9]$/, {
    error: () => i18next.t("validation:hostName")
  });

export const ContainerSettingsSchema = z.strictObject({
  /** Hours by this computer's clock. The same hour twice means the whole day. */
  fromHour: HourSchema,
  /** Names that commands in a container may connect to. Empty closes the network. */
  hosts: z
    .array(HostSchema)
    .max(MAX_HOSTS, { error: () => i18next.t("validation:hostCount", { max: MAX_HOSTS }) })
    .refine((hosts) => new Set(hosts).size === hosts.length, { error: () => i18next.t("validation:hostRepeated") }),
  /** Whether work the foreman starts in those hours runs in a container. */
  isEnabled: z.boolean(),
  toHour: HourSchema
});

export type ContainerSettings = z.infer<typeof ContainerSettingsSchema>;

export const ContainerStateSchema = z.object({
  docker: z.object({
    isReady: z.boolean(),
    /** What Docker said when it is not. */
    reason: z.string()
  }),
  image: z.string(),
  settings: ContainerSettingsSchema
});

export type ContainerState = z.infer<typeof ContainerStateSchema>;
