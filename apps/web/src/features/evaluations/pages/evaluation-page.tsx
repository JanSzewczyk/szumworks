import { Alert, AlertDescription, AlertTitle, Badge, Button, Input, Label, Progress } from "@szum-tech/design-system";
import { EvaluationStatus } from "@szumworks/shared/types/evaluation";
import { useNavigate } from "@tanstack/react-router";
import * as React from "react";
import { useTranslation } from "react-i18next";
import { ConfirmButton } from "~/components/ui/confirm-button";
import { formatUsd } from "~/utils/format";
import { Decision } from "../components/decision";
import { TrialsTable } from "../components/trials-table";
import { VariantResults } from "../components/variant-results";
import { EVALUATION_VARIANTS } from "../constants/labels";
import { useEvaluationAction } from "../mutations/use-evaluation-action";
import { useEvaluation } from "../queries/use-evaluation";

type ResumeProps = {
  budgetUsd: number;
  pending: boolean;
  onResume(budgetUsd: number): void;
};

function Resume({ budgetUsd, pending, onResume }: ResumeProps) {
  const { t } = useTranslation("evaluations");
  const id = React.useId();
  const [budget, setBudget] = React.useState(String(budgetUsd));

  return (
    <div className="flex flex-wrap items-end gap-2">
      <div className="flex flex-col gap-2">
        <Label htmlFor={id}>{t("newBudget")}</Label>
        <Input
          className="w-32"
          id={id}
          inputMode="decimal"
          onChange={(event) => setBudget(event.target.value)}
          value={budget}
        />
      </div>
      <Button loading={pending} onClick={() => onResume(Number(budget))}>
        {t("resume")}
      </Button>
    </div>
  );
}

type EvaluationPageProps = {
  evaluationId: string;
};

export function EvaluationPage({ evaluationId }: EvaluationPageProps) {
  const evaluation = useEvaluation(evaluationId);
  const { t } = useTranslation("evaluations");
  const navigate = useNavigate();
  const action = useEvaluationAction({ onRemoved: () => void navigate({ to: "/evaluations" }) });
  const { agreement, id, status } = evaluation;
  const isRunning = status === EvaluationStatus.RUNNING;
  const progress = t("progressOf", { done: evaluation.done, total: evaluation.total });

  return (
    <>
      <header className="flex flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex flex-col items-start gap-2">
            <h1 className="text-heading-h1">
              {evaluation.projectName}, {t(`sets.${evaluation.set}`)}
            </h1>
            <Badge variant={EVALUATION_VARIANTS[status]}>{t(`status.${status}`)}</Badge>
          </div>
          {isRunning ? (
            <Button loading={action.isPending} onClick={() => action.mutate({ id, type: "stop" })} variant="outline">
              {t("stop")}
            </Button>
          ) : null}
        </div>
        <div className="flex max-w-md flex-col gap-2">
          <Progress aria-label={progress} value={(100 * evaluation.done) / Math.max(evaluation.total, 1)} />
          <p className="text-mute">
            {progress},{" "}
            {t("spentOf", { budget: formatUsd(evaluation.budgetUsd), spent: formatUsd(evaluation.spentUsd) })}
          </p>
        </div>
      </header>

      {evaluation.stopReason ? (
        <Alert>
          <AlertTitle>{t(`stopReasons.${evaluation.stopReason}`)}</AlertTitle>
          {evaluation.stopDetail ? (
            <AlertDescription className="wrap-anywhere">{evaluation.stopDetail}</AlertDescription>
          ) : null}
        </Alert>
      ) : null}
      {status === EvaluationStatus.STOPPED ? (
        <Resume
          budgetUsd={evaluation.budgetUsd}
          onResume={(budget) => action.mutate({ budgetUsd: budget, id, type: "resume" })}
          pending={action.isPending}
        />
      ) : null}

      <section className="flex flex-col gap-3">
        <h2 className="text-heading-h3">{t("variants")}</h2>
        <VariantResults variants={evaluation.variants} />
      </section>
      {status === EvaluationStatus.DONE ? <Decision evaluation={evaluation} /> : null}
      <section className="flex flex-col gap-3">
        <h2 className="text-heading-h3">{t("trials")}</h2>
        {agreement.trials > 0 ? <p>{t("agreement", { agreed: agreement.agreed, trials: agreement.trials })}</p> : null}
        <TrialsTable
          onVerdict={(trialId, isAccepted) => action.mutate({ isAccepted, trialId, type: "verdict" })}
          trials={evaluation.results}
        />
      </section>

      {isRunning ? null : (
        <ConfirmButton
          description={t("removeHint")}
          label={t("remove")}
          onConfirm={() => action.mutate({ id, type: "remove" })}
          title={t("removeTitle")}
        />
      )}
    </>
  );
}
