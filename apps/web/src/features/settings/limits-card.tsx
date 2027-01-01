import { zodResolver } from "@hookform/resolvers/zod";
import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle, toast } from "@szum-tech/design-system";
import { type Limits, LimitsSchema } from "@szumworks/shared";
import { useMutation } from "@tanstack/react-query";
import { Controller, useForm } from "react-hook-form";

import { queries, queryClient, unwrap } from "~/api/queries.ts";
import { saveMemberDefaults } from "~/api/team.ts";
import { FormNumberField } from "~/components/form-fields.tsx";
import { SelectField } from "~/components/select-field.tsx";
import { MODEL_ORDER } from "~/features/team/labels.ts";
import { ui } from "~/i18n/index.ts";

type LimitsCardProps = {
  limits: Limits;
};

export function LimitsCard({ limits }: LimitsCardProps) {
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
    <Card>
      <CardHeader>
        <CardTitle>{text.title}</CardTitle>
        <CardDescription>{text.hint}</CardDescription>
      </CardHeader>
      <CardContent>
        <form
          className="flex flex-col gap-4"
          noValidate
          onSubmit={(event) => void handleSubmit((input) => save.mutate(input))(event)}
        >
          <div className="grid items-start gap-4 md:grid-cols-4">
            <Controller
              control={control}
              name="model"
              render={({ field }) => (
                <SelectField
                  label={ui().common.model}
                  onValueChange={field.onChange}
                  options={MODEL_ORDER.map((value) => ({ label: value, value }))}
                  value={field.value}
                />
              )}
            />
            <FormNumberField control={control} label={text.turns} name="maxTurns" />
            <FormNumberField control={control} label={text.minutes} name="timeoutMinutes" />
            <FormNumberField control={control} label={text.cost} name="maxCostUsd" />
          </div>
          <Button className="self-start" loading={save.isPending} type="submit" variant="outline">
            {text.save}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
