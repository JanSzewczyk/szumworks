import type { ContainerSettings } from "@szumworks/shared/schemas/container";

export const MAX_HOSTS = 30;

/** The night is covered from the start, and nothing in it reaches the network. */
export const DEFAULT_CONTAINER_SETTINGS: ContainerSettings = { fromHour: 22, hosts: [], isEnabled: true, toHour: 7 };
