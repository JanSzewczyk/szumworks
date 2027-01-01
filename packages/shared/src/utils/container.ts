import type { ContainerSettings } from "@szumworks/shared/schemas/container";

/** Whether work started by the foreman at this hour is unattended. */
export function isUnattended({ fromHour, isEnabled, toHour }: ContainerSettings, hour: number): boolean {
  if (!isEnabled) return false;
  if (fromHour === toHour) return true;
  return fromHour < toHour ? hour >= fromHour && hour < toHour : hour >= fromHour || hour < toHour;
}
