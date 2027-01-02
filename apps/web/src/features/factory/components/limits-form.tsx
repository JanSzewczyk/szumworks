import { zodResolver } from "@hookform/resolvers/zod";
import { Button, FieldGroup } from "@szum-tech/design-system";
import type { FactoryLimits } from "@szumworks/shared/schemas/factory";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { FormNumberField, FormTextField } from "~/components/ui/form-fields";
import { SaveError } from "~/components/ui/save-error";
import { Section } from "~/components/ui/section";
import { formatUsd } from "~/utils/format";

import { type FactoryFields, FactoryFormSchema, toFactoryFields } from "../schemas/factory-values";

type LimitsFormProps = {
  limits: FactoryLimits;
  suggestedBudgetUsd: number | null;
  /** Rejects when saving failed, and the form shows why. */
  onSave(limits: FactoryLimits): Promise<unknown>;
};

/** The page reloads the limits while it is open; what is typed here stays until it is saved. */
export function LimitsForm({ limits, suggestedBudgetUsd, onSave }: LimitsFormProps) {
  const { t } = useTranslation(["factory", "common"]);
  const { control, formState, handleSubmit, setError } = useForm<FactoryFields, unknown, FactoryLimits>({
    defaultValues: toFactoryFields(limits),
    resolver: zodResolver(FactoryFormSchema)
  });

  async function submit(typed: FactoryLimits): Promise<void> {
    try {
      await onSave(typed);
    } catch (error) {
      setError("root.server", { message: error instanceof Error ? error.message : String(error) });
    }
  }

  return (
    <Section hint={t("limits.hint")} title={t("limits.title")}>
      <form className="flex max-w-3xl flex-col gap-4" noValidate onSubmit={(event) => void handleSubmit(submit)(event)}>
        <FieldGroup className="border-border divide-border gap-0 divide-y border-y">
          <FormNumberField control={control} label={t("limits.runs")} name="maxRuns" row="short" />
          <FormNumberField control={control} label={t("limits.projectRuns")} name="maxRunsPerProject" row="short" />
          <FormNumberField
            control={control}
            description={t("limits.reviewsHint")}
            label={t("limits.reviews")}
            name="maxReviewsPerProject"
            row="short"
          />
          <FormNumberField
            control={control}
            description={t("limits.roundsHint")}
            label={t("limits.rounds")}
            name="maxFixRounds"
            row="short"
          />
          <FormTextField
            control={control}
            description={
              suggestedBudgetUsd === null
                ? t("limits.budgetHint")
                : t("limits.budgetSuggested", { amount: formatUsd(suggestedBudgetUsd) })
            }
            label={t("limits.budget")}
            name="dailyBudgetUsd"
            row="short"
          />
        </FieldGroup>
        <SaveError messages={[formState.errors.root?.server?.message]} title={t("common:notSaved")} />
        <Button className="self-end" loading={formState.isSubmitting} type="submit">
          {t("limits.save")}
        </Button>
      </form>
    </Section>
  );
}
