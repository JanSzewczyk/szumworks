import { zodResolver } from "@hookform/resolvers/zod";
import { Button, toast } from "@szum-tech/design-system";
import { type Limits, LimitsSchema } from "@szumworks/shared/schemas/team";
import { useMutation } from "@tanstack/react-query";
import { Controller, useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";

import { queries, queryClient, unwrap } from "~/api/queries";
import { FormNumberField } from "~/components/ui/form-fields";
import { SelectField } from "~/components/ui/select-field";
import { saveMemberDefaults } from "~/features/team/api/team";
import { MODEL_ORDER } from "~/features/team/constants/labels";

import { SettingsSection } from "./settings-section";

type LimitsSectionProps = {
  limits: Limits;
};

export function LimitsSection({ limits }: LimitsSectionProps) {
  const { t } = useTranslation(["settings", "common"]);
  const { control, handleSubmit } = useForm<Limits>({ defaultValues: limits, resolver: zodResolver(LimitsSchema) });
  const save = useMutation({
    mutationFn: (input: Limits) => unwrap(saveMemberDefaults(input)),
    onError: (error) => toast.error(error.message),
    onSuccess() {
      toast.success(t("limits.saved"));
      return queryClient.invalidateQueries({ queryKey: queries.memberDefaults().queryKey });
    }
  });

  return (
    <form noValidate onSubmit={(event) => void handleSubmit((input) => save.mutate(input))(event)}>
      <SettingsSection hint={t("limits.hint")} title={t("limits.title")}>
        <Controller
          control={control}
          name="model"
          render={({ field }) => (
            <SelectField
              label={t("common:model")}
              onValueChange={field.onChange}
              options={MODEL_ORDER.map((value) => ({ label: value, value }))}
              row
              value={field.value}
            />
          )}
        />
        <FormNumberField control={control} label={t("limits.turns")} name="maxTurns" row />
        <FormNumberField control={control} label={t("limits.minutes")} name="timeoutMinutes" row />
        <FormNumberField control={control} label={t("limits.cost")} name="maxCostUsd" row />
        <div className="flex justify-end py-4">
          <Button loading={save.isPending} type="submit" variant="outline">
            {t("limits.save")}
          </Button>
        </div>
      </SettingsSection>
    </form>
  );
}
