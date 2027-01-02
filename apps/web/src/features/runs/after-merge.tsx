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
import type { Outcome, OutcomeInput } from "@szumworks/shared/run";
import { useMutation } from "@tanstack/react-query";
import * as React from "react";
import { useTranslation } from "react-i18next";

import { queries, queryClient, unwrap } from "~/api/queries";
import { markOutcome } from "~/api/statistics";
import { SaveError } from "~/components/save-error";
import { TextAreaField } from "~/components/text-fields";

import { CI_VARIANTS } from "./labels";

type AfterMergeFormProps = {
  outcome: Outcome;
  pending: boolean;
  onSave(input: OutcomeInput): void;
};

export function AfterMergeForm({ outcome, pending, onSave }: AfterMergeFormProps) {
  const { t } = useTranslation(["runs", "common"]);
  const id = React.useId();
  const [hasBug, setHasBug] = React.useState(outcome.bugAt !== null);
  const [bugNote, setBugNote] = React.useState(outcome.bugNote);
  const [isReverted, setReverted] = React.useState(outcome.revertedAt !== null);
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
      <Field orientation="horizontal">
        <Checkbox
          checked={isReverted}
          id={`${id}-reverted`}
          onCheckedChange={(checked) => setReverted(checked === true)}
        />
        <FieldLabel htmlFor={`${id}-reverted`}>{t("after.revert")}</FieldLabel>
      </Field>
      <Field orientation="horizontal">
        <Checkbox checked={hasBug} id={`${id}-bug`} onCheckedChange={(checked) => setHasBug(checked === true)} />
        <FieldLabel htmlFor={`${id}-bug`}>{t("after.bug")}</FieldLabel>
      </Field>
      {hasBug ? <TextAreaField label={t("after.bugNote")} onValueChange={setBugNote} value={bugNote} /> : null}
      <Button
        className="self-start"
        loading={pending}
        onClick={() => onSave({ bugNote, hasBug, isReverted })}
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
