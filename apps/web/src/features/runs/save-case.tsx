import {
  Alert,
  AlertDescription,
  Button,
  Checkbox,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  Field,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
  Skeleton,
  toast
} from "@szum-tech/design-system";
import { type CaseDraft, type CaseInput, CaseSet } from "@szumworks/shared/evaluation";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import * as React from "react";
import { useTranslation } from "react-i18next";

import { saveCase } from "~/api/evaluations";
import { queries, queryClient, unwrap } from "~/api/queries";
import { SaveError } from "~/components/save-error";
import { SelectField } from "~/components/select-field";
import { TextAreaField } from "~/components/text-fields";

type CaseFormProps = {
  runId: string;
  draft: CaseDraft;
  pending: boolean;
  onSave(input: CaseInput): void;
};

export function CaseForm({ runId, draft, pending, onSave }: CaseFormProps) {
  const { t } = useTranslation(["runs", "evaluations"]);
  const [description, setDescription] = React.useState(draft.description);
  /** A failed change is often tried on a new model or flow, which is what the development set is for. */
  const [set, setSet] = React.useState<CaseSet>(draft.isSolved ? CaseSet.REGRESSION : CaseSet.DEVELOPMENT);
  const [skipped, setSkipped] = React.useState<Array<string>>([]);

  return (
    <FieldGroup>
      <TextAreaField label={t("case.description")} onValueChange={setDescription} value={description} />
      <FieldSet>
        <FieldLegend>{t("case.tests")}</FieldLegend>
        <p className="text-mute">{t(draft.tests.length > 0 ? "case.testsHint" : "case.noTests")}</p>
        {draft.tests.map((test) => (
          <Field key={test} orientation="horizontal">
            <Checkbox
              checked={!skipped.includes(test)}
              id={`test-${test}`}
              onCheckedChange={(checked) =>
                setSkipped(checked === true ? skipped.filter((item) => item !== test) : [...skipped, test])
              }
            />
            <FieldLabel className="wrap-anywhere" htmlFor={`test-${test}`}>
              {test}
            </FieldLabel>
          </Field>
        ))}
      </FieldSet>
      {draft.isSolved ? null : <p className="text-mute">{t("case.unsolved")}</p>}
      <SelectField
        description={t(`evaluations:setHints.${set}`)}
        label={t("case.set")}
        onValueChange={(value) => setSet(value as CaseSet)}
        options={Object.values(CaseSet).map((value) => ({ label: t(`evaluations:sets.${value}`), value }))}
        value={set}
      />
      <Button
        className="self-start"
        loading={pending}
        onClick={() =>
          onSave({ description, runId, set, tests: draft.tests.filter((test) => !skipped.includes(test)) })
        }
      >
        {t("case.submit")}
      </Button>
    </FieldGroup>
  );
}

type CaseBodyProps = {
  runId: string;
  onSaved(): void;
};

function CaseBody({ runId, onSaved }: CaseBodyProps) {
  const { t } = useTranslation("runs");
  const { data: draft, error } = useQuery({ ...queries.caseDraft(runId), refetchOnMount: true });

  const save = useMutation({
    mutationFn: (input: CaseInput) => unwrap(saveCase(input)),
    onSuccess() {
      toast.success(t("case.saved"));
      onSaved();
      return Promise.all([
        queryClient.invalidateQueries({ queryKey: queries.evaluations().queryKey }),
        queryClient.invalidateQueries({ queryKey: queries.caseDraft(runId).queryKey })
      ]);
    }
  });

  if (error) {
    return (
      <Alert variant="destructive">
        <AlertDescription>{error.message}</AlertDescription>
      </Alert>
    );
  }
  if (!draft) return <Skeleton className="h-64 w-full" />;
  if (draft.refusal) return <p>{draft.refusal}</p>;
  if (draft.caseId) {
    return (
      <Button asChild className="self-start" variant="outline">
        <Link search={{ tab: "cases" }} to="/evaluations">
          {t("case.isCase")}
        </Link>
      </Button>
    );
  }
  return (
    <>
      <CaseForm draft={draft} onSave={(input) => save.mutate(input)} pending={save.isPending} runId={runId} />
      <SaveError messages={[save.error?.message]} title={t("case.notSaved")} />
    </>
  );
}

/** Keeps a finished run as a case to compare variants of the team on. */
export function SaveCase({ runId }: { runId: string }) {
  const { t } = useTranslation("runs");
  const [isOpen, setOpen] = React.useState(false);

  return (
    <Dialog onOpenChange={setOpen} open={isOpen}>
      <DialogTrigger asChild>
        <Button variant="outline">{t("case.save")}</Button>
      </DialogTrigger>
      <DialogContent className="max-h-svh overflow-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t("case.title")}</DialogTitle>
          <DialogDescription>{t("case.hint")}</DialogDescription>
        </DialogHeader>
        <CaseBody onSaved={() => setOpen(false)} runId={runId} />
      </DialogContent>
    </Dialog>
  );
}
