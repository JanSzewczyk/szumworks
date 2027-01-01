import { z } from "zod";

export const MemberRole = {
  DEVELOPER: "developer",
  TESTER: "tester",
  REVIEWER: "reviewer",
  QA: "qa"
} as const;

export const TeamTemplateSchema = z.object({
  role: z.enum(MemberRole),
  name: z.string().trim().min(1),
  /** Agent, skill or command the member is built on. */
  base: z.string().trim().min(1)
});

export const ProfileSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1),
  /** Each group lists alternative script names; the first one the module has joins its gate. */
  gateScripts: z.array(z.array(z.string().trim().min(1)).min(1)),
  team: z.array(TeamTemplateSchema)
});

export type Profile = z.infer<typeof ProfileSchema>;

export const ProfileListSchema = z.array(ProfileSchema);
