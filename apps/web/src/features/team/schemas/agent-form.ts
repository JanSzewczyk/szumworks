import { type MemberSettings, MemberSettingsSchema } from "@szumworks/shared/schemas/team";
import { BaseKind, MemberRole } from "@szumworks/shared/types/team";
import i18next from "i18next";
import { z } from "zod";

/** Says what is missing at its field, also while another field is wrong. */
const whenever = { when: () => true };

/** Everything an agent is set to, with the defaults filled in. The server judges the same by `settingsProblems`. */
export const AgentFormSchema = MemberSettingsSchema.extend({
  /** Empty for a new agent: a role gives permissions, so none is taken for granted. */
  role: z.custom<MemberRole | "">().pipe(z.enum(MemberRole, { error: () => i18next.t("team:chooseRole") }))
})
  .refine(({ base, description }) => base.kind !== BaseKind.NONE || description.trim() !== "", {
    ...whenever,
    error: () => i18next.t("member:describe"),
    path: ["description"]
  })
  .refine(({ base }) => base.kind === BaseKind.NONE || base.ref.trim() !== "", {
    ...whenever,
    error: ({ input }) =>
      (input as AgentFormValues).base.kind === BaseKind.COMMAND
        ? i18next.t("team:enterCommand")
        : i18next.t("member:pickBase"),
    path: ["base"]
  });

export type AgentFormValues = Omit<MemberSettings, "role"> & { role: MemberRole | "" };
