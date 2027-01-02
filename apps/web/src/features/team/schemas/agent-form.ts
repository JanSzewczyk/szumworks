import { MemberSettingsSchema } from "@szumworks/shared/schemas/team";
import { BaseKind } from "@szumworks/shared/types/team";
import i18next from "i18next";
import type { z } from "zod";

/** Says what is missing at its field, also while another field is wrong. */
const whenever = { when: () => true };

/** Everything an agent is set to, with the defaults filled in. The server judges the same by `settingsProblems`. */
export const AgentFormSchema = MemberSettingsSchema.refine(
  ({ base, description }) => base.kind !== BaseKind.NONE || description.trim() !== "",
  { ...whenever, error: () => i18next.t("member:describe"), path: ["description"] }
).refine(({ base }) => base.kind === BaseKind.NONE || base.ref.trim() !== "", {
  ...whenever,
  error: () => i18next.t("member:pickBase"),
  path: ["base"]
});

export type AgentFormValues = z.infer<typeof AgentFormSchema>;
