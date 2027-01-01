import { zodResolver } from "@hookform/resolvers/zod";
import { Button, toast } from "@szum-tech/design-system";
import { type Limits, LimitsSchema } from "@szumworks/shared";
import { useMutation } from "@tanstack/react-query";
import { Controller, useForm } from "react-hook-form";

import { queries, queryClient, unwrap } from "~/api/queries.ts";
import { saveMemberDefaults } from "~/api/team.ts";
import { FormNumberField } from "~/components/form-fields.tsx";
import { SelectField } from "~/components/select-field.tsx";
import { MODEL_ORDER } from "~/features/team/labels.ts";
import { ui } from "~/i18n/index.ts";

import { SettingsSection } from "./settings-section.tsx";

type LimitsSectionProps = {
  limits: Limits;
};

export function LimitsSection({ limits }: LimitsSectionProps) {
  const { control, handleSubmit } = useForm<Limits>({ defaultValues: limits, resolver: zodResolver(LimitsSchema) });
  const text = ui().settings.limits;
  const save = useMutation({
    mutationFn: (input: Limits) => unwrap(saveMemberDefaults(input)),
    onError: (error) => toast.error(error.message),
    onSuccess() {
      toast.success(text.saved);
      return queryClient.invalidateQueries({ queryKey: queries.memberDefaults().queryKey });
    }
  });

  return (
    <form noValidate onSubmit={(event) => void handleSubmit((input) => save.mutate(input))(event)}>
      <SettingsSection hint={text.hint} title={text.title}>
        <Controller
          control={control}
          name="model"
          render={({ field }) => (
            <SelectField
              label={ui().common.model}
              onValueChange={field.onChange}
              options={MODEL_ORDER.map((value) => ({ label: value, value }))}
              row
              value={field.value}
            />
          )}
        />
        <FormNumberField control={control} label={text.turns} name="maxTurns" row />
        <FormNumberField control={control} label={text.minutes} name="timeoutMinutes" row />
        <FormNumberField control={control} label={text.cost} name="maxCostUsd" row />
        <div className="flex justify-end py-4">
          <Button loading={save.isPending} type="submit" variant="outline">
            {text.save}
          </Button>
        </div>
      </SettingsSection>
    </form>
  );
}
