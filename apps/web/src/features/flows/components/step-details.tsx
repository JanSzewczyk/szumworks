import type { FlowStep, RunFlow } from "@szumworks/shared/types/flow";
import { useTranslation } from "react-i18next";

import { gateText, wayBackText, whenText, whoText } from "../utils/step-text";
import { PanelCard } from "./panel-card";

type StepDetailsProps = {
  flow: RunFlow;
  step: FlowStep;
  onClose(): void;
};

/** What one step of a flow does, who does it and what happens when it does not pass. */
export function StepDetails({ flow, step, onClose }: StepDetailsProps) {
  const { t } = useTranslation(["flows", "runs"]);
  const facts = [
    { label: t("columns.who"), value: whoText(step) },
    { label: t("columns.when"), value: whenText(step) },
    { label: t("columns.gate"), value: gateText(flow, step) },
    { label: t("columns.back"), value: wayBackText(step) }
  ].filter(({ value }) => value !== null);

  return (
    <PanelCard description={t(`does.${step.kind}`)} onClose={onClose} title={t(`runs:steps.${step.kind}`)}>
      <dl className="flex flex-col gap-4">
        {facts.map(({ label, value }) => (
          <div key={label}>
            <dt className="text-mute">{label}</dt>
            <dd className="text-body-sm">{value}</dd>
          </div>
        ))}
      </dl>
    </PanelCard>
  );
}
