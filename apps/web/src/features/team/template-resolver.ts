import { type MemberOverrides, type TemplateInput, TemplateInputSchema } from "@szumworks/shared";
import type { Resolver } from "react-hook-form";

import { fieldErrors } from "~/components/form-errors.ts";
import { ui } from "~/i18n/index.ts";

/** The form holds one object; what comes out of it is the template. */
export type TemplateValues = { settings: MemberOverrides };

export const templateResolver: Resolver<TemplateValues, unknown, TemplateInput> = ({ settings }) => {
  const parsed = TemplateInputSchema.safeParse(settings);
  return parsed.success
    ? { errors: {}, values: parsed.data }
    : { errors: fieldErrors<TemplateValues>([{ field: "settings", message: ui().team.invalidTemplate }]), values: {} };
};
