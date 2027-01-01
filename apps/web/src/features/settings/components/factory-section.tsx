import { zodResolver } from "@hookform/resolvers/zod";
import { Button, toast } from "@szum-tech/design-system";
import type { FactoryLimits, FactoryState } from "@szumworks/shared/schemas/factory";
import { useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { queries, queryClient, unwrap } from "~/api/queries";
import { FormNumberField, FormTextField } from "~/components/ui/form-fields";
import { saveFactoryLimits } from "~/features/factory/api/factory";
import { formatUsd } from "~/utils/format";

import { type FactoryFields, FactoryFormSchema, toFactoryFields } from "../schemas/factory-values";
import { SettingsSection } from "./settings-section";

type FactorySectionProps = {
  factory: FactoryState;
};

export function FactorySection({ factory: { limits, suggestedBudgetUsd } }: FactorySectionProps) {
  const { t } = useTranslation("settings");
  const { control, handleSubmit } = useForm<FactoryFields, unknown, FactoryLimits>({
    defaultValues: toFactoryFields(limits),
    resolver: zodResolver(FactoryFormSchema)
  });
  const save = useMutation({
    mutationFn: (input: FactoryLimits) => unwrap(saveFactoryLimits(input)),
    onError: (error) => toast.error(error.message),
    onSuccess() {
      toast.success(t("factory.saved"));
      return queryClient.invalidateQueries({ queryKey: queries.factory().queryKey });
    }
  });

  return (
    <form noValidate onSubmit={(event) => void handleSubmit((input) => save.mutate(input))(event)}>
      <SettingsSection hint={t("factory.hint")} title={t("factory.title")}>
        <FormNumberField
          control={control}
          description={t("factory.reviewsHint")}
          label={t("factory.reviews")}
          name="maxReviewsPerProject"
          row
        />
        <FormNumberField control={control} label={t("factory.projectRuns")} name="maxRunsPerProject" row />
        <FormNumberField control={control} label={t("factory.runs")} name="maxRuns" row />
        <FormNumberField
          control={control}
          description={t("factory.roundsHint")}
          label={t("factory.rounds")}
          name="maxFixRounds"
          row
        />
        <FormTextField
          control={control}
          description={
            suggestedBudgetUsd === null
              ? t("factory.budgetHint")
              : t("factory.budgetSuggested", { amount: formatUsd(suggestedBudgetUsd) })
          }
          label={t("factory.budget")}
          name="dailyBudgetUsd"
          row
        />
        <div className="flex justify-end py-4">
          <Button loading={save.isPending} type="submit" variant="outline">
            {t("factory.save")}
          </Button>
        </div>
      </SettingsSection>
    </form>
  );
}
