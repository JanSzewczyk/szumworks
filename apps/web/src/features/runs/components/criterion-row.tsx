import { Badge } from "@szum-tech/design-system";
import type { RunEvidence } from "@szumworks/shared/schemas/run";
import { EvidenceKind } from "@szumworks/shared/types/run";
import { useTranslation } from "react-i18next";
import type { CriterionView } from "../utils/run-view";
import { screenUrl } from "../utils/screen-url";

const STATE_VARIANTS = { met: "success", notMet: "error", unproven: "warning" } as const;

type ProofProps = {
  proof: RunEvidence;
  runId: string;
};

function Proof({ proof, runId }: ProofProps) {
  const { t } = useTranslation("runs");
  const { kind, name, ref, text, isValid } = proof;
  const url = screenUrl(runId, proof.id);

  return (
    <div className="grid gap-x-4 gap-y-1 sm:grid-cols-[10rem_1fr]">
      <dt className="text-mute">{t(`proofs.kinds.${kind}`)}</dt>
      <dd className="text-body-sm flex min-w-0 flex-col items-start gap-1 wrap-anywhere">
        {isValid ? null : <span className="text-warning-text">{t("proofs.stale")}</span>}
        <span>{name}</span>
        {kind === EvidenceKind.SCREENSHOT ? (
          <a className="rounded focus-visible:outline-2" href={url} rel="noreferrer" target="_blank">
            <img alt={name} className="border-border max-h-64 max-w-full rounded border" loading="lazy" src={url} />
          </a>
        ) : (
          <code className="text-code">{ref}</code>
        )}
        {kind === EvidenceKind.COMMAND && text !== "" ? (
          <details className="w-full">
            <summary className="text-small cursor-pointer">{t("proofs.output")}</summary>
            <pre className="text-code mt-2 max-h-64 overflow-auto whitespace-pre-wrap">{text}</pre>
          </details>
        ) : null}
      </dd>
    </div>
  );
}

type CriterionRowProps = {
  criterion: CriterionView;
  runId: string;
};

/** A criterion with what proves it, then with what the team says about it. */
export function CriterionRow({ criterion, runId }: CriterionRowProps) {
  const { t } = useTranslation(["runs", "team"]);
  const { judgements, proofs, state, text } = criterion;

  return (
    <li className="border-border flex flex-col gap-3 rounded border p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <span className="text-body-default min-w-0 flex-1 wrap-anywhere">{text}</span>
        <Badge variant={STATE_VARIANTS[state]}>{t(`criteria.${state}`)}</Badge>
      </div>
      {proofs.length + judgements.length > 0 ? (
        <dl className="flex flex-col gap-2">
          {proofs.map((proof) => (
            <Proof key={proof.id} proof={proof} runId={runId} />
          ))}
          {judgements.map(({ step, role, met, text: said }) => (
            <div className="grid gap-x-4 gap-y-1 sm:grid-cols-[10rem_1fr]" key={step.id}>
              <dt className="text-mute">
                {step.memberName ?? t(`team:roles.${role}`)}
                {met ? null : ` (${t("criteria.notMet")})`}
              </dt>
              <dd className="text-body-sm wrap-anywhere whitespace-pre-wrap">{said}</dd>
            </div>
          ))}
        </dl>
      ) : null}
    </li>
  );
}
