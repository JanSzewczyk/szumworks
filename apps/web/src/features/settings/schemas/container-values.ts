import { type ContainerSettings, ContainerSettingsSchema } from "@szumworks/shared/schemas/container";
import { z } from "zod";

const HostsSchema = ContainerSettingsSchema.shape.hosts;

/** Addresses are typed one per line, and what is wrong with any of them belongs to the one field. */
export const ContainerFormSchema = ContainerSettingsSchema.extend({
  hosts: z.string().transform((text, context): Array<string> => {
    const lines = text.split("\n").map((line) => line.trim());
    const { data, error } = HostsSchema.safeParse(lines.filter(Boolean));
    if (data) return data;
    for (const message of new Set(error.issues.map((issue) => issue.message))) {
      context.addIssue({ code: "custom", message });
    }
    return z.NEVER;
  })
});

export type ContainerFields = z.input<typeof ContainerFormSchema>;

export function toContainerFields(settings: ContainerSettings): ContainerFields {
  return { ...settings, hosts: settings.hosts.join("\n") };
}
