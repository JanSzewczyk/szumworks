import { Button } from "@szum-tech/design-system";
import type { FlowContent, PlannedFlowStep } from "@szumworks/shared/schemas/flow";
import type { RunFlow, RunStepKind } from "@szumworks/shared/types/flow";
import { isOptionalStep, isVerdictStep, rolesFor } from "@szumworks/shared/utils/flow";
import { PlusIcon } from "lucide-react";
import * as React from "react";
import { flushSync } from "react-dom";
import { useTranslation } from "react-i18next";

import { stepsOfContent } from "../utils/edited-flow";
import { addStep, missingSteps, stepBefore } from "../utils/flow-edit";
import { FlowList } from "./flow-list";
import { StepActions, StepGateField, StepRoleField } from "./step-controls";

type FlowEditorProps = {
  flow: RunFlow;
  draft: FlowContent;
  /** `said` is for screen readers. */
  onChange(draft: FlowContent, said?: string): void;
};

/** The steps of a flow with what the user may change about them. Whatever protects the user has no controls. */
export function FlowEditor({ flow, draft, onChange }: FlowEditorProps) {
  const { t } = useTranslation(["flows", "runs"]);
  const list = React.useRef<HTMLDivElement>(null);
  const missing = missingSteps(flow, draft);

  function add(step: PlannedFlowStep): void {
    const next = addStep(flow, draft, step);
    const before = stepBefore(flow, next, step.kind);
    const names = { before: before ? t(`runs:steps.${before}`) : "", step: t(`runs:steps.${step.kind}`) };
    flushSync(() => onChange(next, t("added", names)));
    list.current?.querySelector<HTMLElement>(`[data-step="${step.kind}"] button:enabled`)?.focus();
  }

  function focusAdd(kind: RunStepKind): void {
    list.current?.querySelector<HTMLElement>(`[data-add="${kind}"]`)?.focus();
  }

  return (
    <div className="flex flex-col gap-4" ref={list}>
      <FlowList
        edit={{
          actions: (step) =>
            isOptionalStep(step.kind) ? (
              <StepActions
                draft={draft}
                flow={flow}
                onChange={onChange}
                onRemoved={() => focusAdd(step.kind)}
                step={step}
              />
            ) : null,
          gate: (step) =>
            isVerdictStep(flow, step.kind) ? (
              <StepGateField className="w-56" draft={draft} onChange={onChange} step={step} />
            ) : null,
          who: (step) =>
            rolesFor(step).length > 1 ? (
              <StepRoleField className="w-44" draft={draft} onChange={onChange} step={step} />
            ) : null
        }}
        flow={flow}
        steps={stepsOfContent(flow, draft)}
      />
      <p className="text-mute">{t("fixedHint")}</p>
      {missing.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {missing.map((step) => (
            <Button data-add={step.kind} key={step.kind} onClick={() => add(step)} size="sm" variant="outline">
              <PlusIcon />
              {t("addStep")}: {t(`runs:steps.${step.kind}`)}
            </Button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
