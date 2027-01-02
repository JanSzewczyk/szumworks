import type { FlowContent } from "@szumworks/shared/schemas/flow";
import type { FlowStep, RunFlow } from "@szumworks/shared/types/flow";
import { isOptionalStep, isVerdictStep, rolesFor } from "@szumworks/shared/utils/flow";
import { LockIcon } from "lucide-react";
import { useTranslation } from "react-i18next";

import { gateText, staysText, whoText } from "../utils/step-text";
import { PanelCard } from "./panel-card";
import { StepActions, StepGateField, StepRoleField } from "./step-controls";

type StepEditorProps = {
  flow: RunFlow;
  draft: FlowContent;
  step: FlowStep;
  /** `said` is for screen readers. */
  onChange(draft: FlowContent, said?: string): void;
  onClose(): void;
  onRemoved(): void;
};

/** One step of the draft: the same controls as in its row of the list, or why there are none. */
export function StepEditor({ flow, draft, step, onChange, onClose, onRemoved }: StepEditorProps) {
  const { t } = useTranslation(["flows", "runs"]);
  const gate = isVerdictStep(flow, step.kind) ? (
    <StepGateField className="w-full" draft={draft} onChange={onChange} step={step} />
  ) : (
    gateText(flow, step)
  );

  return (
    <PanelCard description={t(`does.${step.kind}`)} onClose={onClose} title={t(`runs:steps.${step.kind}`)}>
      <div className="flex flex-col gap-4">
        <dl className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <dt className="text-mute">{t("columns.who")}</dt>
            <dd className="text-body-sm">
              {rolesFor(step).length > 1 ? (
                <StepRoleField className="w-full" draft={draft} onChange={onChange} step={step} />
              ) : (
                whoText(step)
              )}
            </dd>
          </div>
          {gate === null ? null : (
            <div className="flex flex-col gap-1">
              <dt className="text-mute">{t("columns.gate")}</dt>
              <dd className="text-body-sm">{gate}</dd>
            </div>
          )}
        </dl>
        {isOptionalStep(step.kind) ? (
          <StepActions draft={draft} flow={flow} hasText onChange={onChange} onRemoved={onRemoved} step={step} />
        ) : (
          <p className="text-mute flex gap-2">
            <LockIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
            {staysText(step)}
          </p>
        )}
      </div>
    </PanelCard>
  );
}
