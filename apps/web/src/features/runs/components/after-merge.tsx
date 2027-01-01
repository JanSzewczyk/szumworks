import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Checkbox,
  Field,
  FieldGroup,
  FieldLabel,
  toast
} from "@szum-tech/design-system";
import type { Outcome, OutcomeInput } from "@szumworks/shared/schemas/run";
import { useMutation } from "@tanstack/react-query";
import * as React from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { useTranslation } from "react-i18next";

import { queries, queryClient, unwrap } from "~/api/queries";
import { SaveError } from "~/components/ui/save-error";
import { TextAreaField } from "~/components/ui/text-fields";
import { markOutcome } from "~/features/statistics/api/statistics";

import { CI_VARIANTS } from "../constants/labels";

type AfterMergeFormProps = {
  outcome: Outcome;
  pending: boolean;
  onSave(input: OutcomeInput): void;
};

export function AfterMergeForm({ outcome, pending, onSave }: AfterMergeFormProps) {
  const { t } = useTranslation(["runs", "common"]);
  const id = React.useId();
  const { control, handleSubmit } = useForm<OutcomeInput>({
    defaultValues: {
      bugNote: outcome.bugNote,
      hasBug: outcome.bugAt !== null,
      isReverted: outcome.revertedAt !== null
    }
  });
  const hasBug = useWatch({ control, name: "hasBug" });
  const ciVariant = outcome.ci ? CI_VARIANTS[outcome.ci] : "default";

  return (
    <FieldGroup>
      <div className="flex flex-wrap items-center gap-2">
        <span>{t("after.ci")}</span>
        {outcome.ci ? (
          <Badge variant={ciVariant === "default" ? "secondary" : ciVariant}>{t(`publish.ci.${outcome.ci}`)}</Badge>
        ) : (
          <span className="text-mute">{t("after.ciUnknown")}</span>
        )}
      </div>
      {outcome.revertCommit ? (
        <p className="wrap-anywhere">{t("after.revertFound", { commit: outcome.revertCommit.slice(0, 7) })}</p>
      ) : null}
      <Controller
        control={control}
        name="isReverted"
        render={({ field }) => (
          <Field orientation="horizontal">
            <Checkbox
              checked={field.value}
              id={`${id}-reverted`}
              onCheckedChange={(checked) => field.onChange(checked === true)}
            />
            <FieldLabel htmlFor={`${id}-reverted`}>{t("after.revert")}</FieldLabel>
          </Field>
        )}
      />
      <Controller
        control={control}
        name="hasBug"
        render={({ field }) => (
          <Field orientation="horizontal">
            <Checkbox
              checked={field.value}
              id={`${id}-bug`}
              onCheckedChange={(checked) => field.onChange(checked === true)}
            />
            <FieldLabel htmlFor={`${id}-bug`}>{t("after.bug")}</FieldLabel>
          </Field>
        )}
      />
      {hasBug ? (
        <Controller
          control={control}
          name="bugNote"
          render={({ field }) => (
            <TextAreaField label={t("after.bugNote")} onValueChange={field.onChange} value={field.value} />
          )}
        />
      ) : null}
      <Button
        className="self-start"
        loading={pending}
        onClick={() => void handleSubmit((values) => onSave(values))()}
        variant="outline"
      >
        {t("common:save")}
      </Button>
    </FieldGroup>
  );
}

/** What became of a merged change: CI and reverts are looked up, bugs the user says. */
export function AfterMerge({ runId, outcome }: { runId: string; outcome: Outcome }) {
  const { t } = useTranslation(["runs", "common"]);

  const save = useMutation({
    mutationFn: (input: OutcomeInput) => unwrap(markOutcome(runId, input)),
    onSuccess() {
      toast.success(t("after.saved"));
      return queryClient.invalidateQueries({ queryKey: queries.run(runId).queryKey });
    }
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>{t("after.title")}</h2>
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <AfterMergeForm onSave={(input) => save.mutate(input)} outcome={outcome} pending={save.isPending} />
        <SaveError messages={[save.error?.message]} title={t("common:notSaved")} />
      </CardContent>
    </Card>
  );
}
