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

export const MAX_HOSTS = 30;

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

/** The night is covered from the start, and nothing in it reaches the network. */
export const DEFAULT_CONTAINER_SETTINGS: ContainerSettings = { fromHour: 22, hosts: [], isEnabled: true, toHour: 7 };

/** Whether work started by the foreman at this hour is unattended. */
export function isUnattended({ fromHour, isEnabled, toHour }: ContainerSettings, hour: number): boolean {
  if (!isEnabled) return false;
  if (fromHour === toHour) return true;
  return fromHour < toHour ? hour >= fromHour && hour < toHour : hour >= fromHour || hour < toHour;
}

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
