import { MemberRole } from "@szumworks/shared/types/team";
import { z } from "zod";

export const TeamTemplateSchema = z.object({
  /** Agent, skill or command the member is built on. */
  base: z.string().trim().min(1),
  name: z.string().trim().min(1),
  role: z.enum(MemberRole)
});

export const ProfileSchema = z.object({
  /** Each group lists alternative script names; the first one the module has joins its gate. */
  gateScripts: z.array(z.array(z.string().trim().min(1)).min(1)),
  id: z.string().min(1),
  name: z.string().trim().min(1),
  team: z.array(TeamTemplateSchema)
});

export type Profile = z.infer<typeof ProfileSchema>;

export const ProfileListSchema = z.array(ProfileSchema);
