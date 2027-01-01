import {
  Alert,
  AlertDescription,
  AlertTitle,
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
import type { CaseDraft, CaseInput } from "@szumworks/shared/schemas/evaluation";
import { CaseSet } from "@szumworks/shared/types/evaluation";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import * as React from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { queries, queryClient, unwrap } from "~/api/queries";
import { SaveError } from "~/components/ui/save-error";
import { SelectField } from "~/components/ui/select-field";
import { TextAreaField } from "~/components/ui/text-fields";
import { saveCase } from "~/features/evaluations/api/evaluations";

type CaseValues = {
  description: string;
  set: CaseSet;
  /** Test files left out. */
  skipped: Array<string>;
};

type CaseFormProps = {
  runId: string;
  draft: CaseDraft;
  pending: boolean;
  onSave(input: CaseInput): void;
};

export function CaseForm({ runId, draft, pending, onSave }: CaseFormProps) {
  const { t } = useTranslation(["runs", "evaluations"]);
  const { control, handleSubmit } = useForm<CaseValues>({
    defaultValues: {
      description: draft.description,
      /** A failed change is often tried on a new model or flow, which is what the development set is for. */
      set: draft.isSolved ? CaseSet.REGRESSION : CaseSet.DEVELOPMENT,
      skipped: []
    }
  });
  const set = useWatch({ control, name: "set" });

  function submit({ description, set: chosen, skipped }: CaseValues): void {
    const left = new Set(skipped);
    onSave({ description, runId, set: chosen, tests: draft.tests.filter((test) => !left.has(test)) });
  }

  return (
    <FieldGroup>
      <Controller
        control={control}
        name="description"
        render={({ field }) => (
          <TextAreaField label={t("case.description")} onValueChange={field.onChange} value={field.value} />
        )}
      />
      <Controller
        control={control}
        name="skipped"
        render={({ field }) => (
          <FieldSet>
            <FieldLegend>{t("case.tests")}</FieldLegend>
            <p className="text-mute">{t(draft.tests.length > 0 ? "case.testsHint" : "case.noTests")}</p>
            {draft.tests.map((test) => (
              <Field key={test} orientation="horizontal">
                <Checkbox
                  checked={!field.value.includes(test)}
                  id={`test-${test}`}
                  onCheckedChange={(checked) =>
                    field.onChange(
                      checked === true ? field.value.filter((item) => item !== test) : [...field.value, test]
                    )
                  }
                />
                <FieldLabel className="wrap-anywhere" htmlFor={`test-${test}`}>
                  {test}
                </FieldLabel>
              </Field>
            ))}
          </FieldSet>
        )}
      />
      {draft.isSolved ? null : <p className="text-mute">{t("case.unsolved")}</p>}
      <Controller
        control={control}
        name="set"
        render={({ field }) => (
          <SelectField
            description={t(`evaluations:setHints.${set}`)}
            label={t("case.set")}
            onValueChange={field.onChange}
            options={Object.values(CaseSet).map((value) => ({ label: t(`evaluations:sets.${value}`), value }))}
            value={field.value}
          />
        )}
      />
      <Button className="self-start" loading={pending} onClick={() => void handleSubmit(submit)()}>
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
        <AlertTitle>{t("case.failed")}</AlertTitle>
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
