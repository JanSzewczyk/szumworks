import { type FactoryLimits, FactoryLimitsSchema } from "@szumworks/shared/schemas/factory";
import { z } from "zod";

/** The budget is kept as typed: an empty field means no budget, which a number cannot say. */
export const FactoryFormSchema = FactoryLimitsSchema.extend({
  dailyBudgetUsd: z
    .string()
    .transform((text) => (text.trim() === "" ? null : Number(text.trim().replace(",", "."))))
    .pipe(FactoryLimitsSchema.shape.dailyBudgetUsd)
});

export type FactoryFields = z.input<typeof FactoryFormSchema>;

export function toFactoryFields({ dailyBudgetUsd, ...limits }: FactoryLimits): FactoryFields {
  return { ...limits, dailyBudgetUsd: dailyBudgetUsd === null ? "" : String(dailyBudgetUsd) };
}
