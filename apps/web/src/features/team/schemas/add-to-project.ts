import { MemberInputSchema } from "@szumworks/shared/schemas/team";
import { z } from "zod";

/** What is asked when an agent joins a project; everything else it has from the agent. */
export const AddToProjectSchema = MemberInputSchema.pick({ isDefault: true, scope: true }).extend({
  projectId: z.string()
});

export type AddToProjectValues = z.infer<typeof AddToProjectSchema>;
