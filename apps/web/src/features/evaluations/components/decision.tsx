import { Card, CardContent, CardHeader, CardTitle } from "@szum-tech/design-system";
import { formatDateTime } from "@szumworks/shared/i18n/language";
import type { EvaluationDetails } from "@szumworks/shared/schemas/evaluation";
import { ChoiceKind } from "@szumworks/shared/types/evaluation";
import * as React from "react";
import { useTranslation } from "react-i18next";
import { ConfirmButton } from "~/components/ui/confirm-button";
import { TextField } from "~/components/ui/text-fields";
import { chooseVariant, undoChoice } from "../api/evaluations";

import { useEvaluationAction } from "../mutations/use-evaluation-action";

/** The variant that did better than the team at the start: more successes, then the lower cost. `0` when none did. */
function bestOf(variants: EvaluationDetails["variants"]): number {
  function score({ result }: EvaluationDetails["variants"][number]): [number, number] {
    return [result.counted === 0 ? 0 : result.passed / result.counted, -(result.costUsd ?? 0)];
  }
  function beats(left: [number, number], right: [number, number]): boolean {
    return left[0] > right[0] || (left[0] === right[0] && left[1] > right[1]);
  }
  return variants.reduce(
    (best, variant, index) => {
      const value = score(variant);
      return beats(value, best.value) ? { index, value } : best;
    },
    { index: 0, value: variants[0] ? score(variants[0]) : ([0, 0] as [number, number]) }
  ).index;
}

type DecisionProps = {
  evaluation: EvaluationDetails;
};

/** One button switches to a better variant; the previous team stays and can be restored. */
export function Decision({ evaluation: { choice, id, variants } }: DecisionProps) {
  const { t } = useTranslation("evaluations");
  const action = useEvaluationAction();
  const [note, setNote] = React.useState("");
  const isOpen = !choice || choice.undoneAt !== null;
  const best = bestOf(variants);

  function choose(variant: number): void {
    action.mutate(() => chooseVariant(id, { note, variant }));
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>{t("decision")}</h2>
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col items-start gap-4">
        {choice ? (
          <>
            <p>
              {t(choice.kind === ChoiceKind.APPLIED ? "applied" : "kept", {
                date: formatDateTime(choice.at, "medium"),
                number: choice.variant + 1
              })}
            </p>
            {choice.note ? <p className="text-mute wrap-anywhere">{choice.note}</p> : null}
            {choice.undoneAt ? <p>{t("undone", { date: formatDateTime(choice.undoneAt, "medium") })}</p> : null}
          </>
        ) : null}
        {choice && choice.kind === ChoiceKind.APPLIED && choice.undoneAt === null ? (
          <ConfirmButton
            description={t("switchHint")}
            harmless
            label={t("undo")}
            onConfirm={() => action.mutate(() => undoChoice(id))}
            title={t("undo")}
          />
        ) : null}
        {isOpen ? (
          <>
            <div className="w-full max-w-md">
              <TextField label={t("note")} onValueChange={setNote} value={note} />
            </div>
            <div className="flex flex-wrap gap-2">
              {variants.slice(1).map((variant, index) => (
                <ConfirmButton
                  description={t("switchHint")}
                  disabled={action.isPending}
                  harmless
                  key={JSON.stringify(variant.changes)}
                  label={t("switch", { number: index + 2 })}
                  onConfirm={() => choose(index + 1)}
                  primary={index + 1 === best}
                  title={t("switchTitle", { number: index + 2 })}
                />
              ))}
              <ConfirmButton
                description={t("keep")}
                disabled={action.isPending}
                harmless
                label={t("keep")}
                onConfirm={() => choose(0)}
                title={t("keep")}
              />
            </div>
          </>
        ) : null}
      </CardContent>
    </Card>
  );
}
