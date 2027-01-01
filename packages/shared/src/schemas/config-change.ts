import { ConfigPart } from "@szumworks/shared/types/config-change";
import { z } from "zod";

export const ConfigChangeSchema = z.object({
  from: z.string(),
  /** The member, the plugin or the flow it is about; empty for the rest. */
  name: z.string(),
  part: z.enum(ConfigPart),
  to: z.string()
});

export type ConfigChange = z.infer<typeof ConfigChangeSchema>;
