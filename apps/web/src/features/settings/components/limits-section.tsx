import { zodResolver } from "@hookform/resolvers/zod";
import { Button, toast } from "@szum-tech/design-system";
import { type Limits, LimitsSchema } from "@szumworks/shared/schemas/team";
import { Controller, useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { FormNumberField } from "~/components/ui/form-fields";
import { SelectField } from "~/components/ui/select-field";
import { MODEL_ORDER, useSaveMemberDefaults } from "~/features/team";

import { SettingsSection } from "./settings-section";

type LimitsSectionProps = {
  limits: Limits;
};

export function LimitsSection({ limits }: LimitsSectionProps) {
  const { t } = useTranslation(["settings", "common"]);
  const { control, handleSubmit } = useForm<Limits>({ defaultValues: limits, resolver: zodResolver(LimitsSchema) });
  const save = useSaveMemberDefaults({ onSaved: () => toast.success(t("limits.saved")) });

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
