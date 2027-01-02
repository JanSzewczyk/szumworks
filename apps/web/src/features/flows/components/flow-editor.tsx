import { Button, Select, SelectContent, SelectItem } from "@szum-tech/design-system";
import type { FlowContent } from "@szumworks/shared/schemas/flow";
import { type FlowStep, type RunFlow, type RunStepKind, StepGate } from "@szumworks/shared/types/flow";
import type { MemberRole } from "@szumworks/shared/types/team";
import { isOptionalStep, isVerdictStep, rolesFor } from "@szumworks/shared/utils/flow";
import { ArrowDownIcon, ArrowUpIcon, PlusIcon, TrashIcon } from "lucide-react";
import type * as React from "react";
import { useTranslation } from "react-i18next";

import { stepsOfContent } from "../utils/edited-flow";
import { addStep, changeStep, missingSteps, moveStep, removeStep } from "../utils/flow-edit";
import { FlowList } from "./flow-list";

const BLOCKING = "blocking";

type FlowEditorProps = {
  flow: RunFlow;
  draft: FlowContent;
  onChange(draft: FlowContent): void;
};

/** The steps of a flow with what the user may change about them. Whatever protects the user has no controls. */
export function FlowEditor({ flow, draft, onChange }: FlowEditorProps) {
  const { t } = useTranslation(["flows", "runs", "team"]);
  const missing = missingSteps(flow, draft);

  function roleField({ kind, role }: FlowStep): React.ReactNode {
    const roles = rolesFor({ kind, role });
    return roles.length < 2 ? null : (
      <Select
        aria-label={t("roleOf", { step: t(`runs:steps.${kind}`) })}
        className="w-44"
        onValueChange={(value) => onChange(changeStep(draft, kind, { role: value as MemberRole }))}
        value={role ?? ""}
      >
        <SelectContent>
          {roles.map((item) => (
            <SelectItem key={item} value={item}>
              {t(`team:roles.${item}`)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    );
  }

  function gateField({ gate, kind }: FlowStep): React.ReactNode {
    return isVerdictStep(flow, kind) ? (
      <Select
        aria-label={t("gateOf", { step: t(`runs:steps.${kind}`) })}
        className="w-56"
        onValueChange={(value) => onChange(changeStep(draft, kind, { isBlocking: value === BLOCKING }))}
        value={gate === StepGate.REVIEW ? BLOCKING : "advice"}
      >
        <SelectContent>
          <SelectItem value={BLOCKING}>{t("blocking")}</SelectItem>
          <SelectItem value="advice">{t("advice")}</SelectItem>
        </SelectContent>
      </Select>
    ) : null;
  }

  function actions({ kind }: FlowStep): React.ReactNode {
    if (!isOptionalStep(kind)) return null;
    const step = t(`runs:steps.${kind}`);
    const up = moveStep(flow, draft, kind, -1);
    const down = moveStep(flow, draft, kind, 1);
    return (
      <div className="flex gap-1 lg:justify-end">
        <Button
          aria-label={t("up", { step })}
          disabled={up === null}
          onClick={() => (up ? onChange(up) : undefined)}
          size="icon-sm"
          variant="ghost"
        >
          <ArrowUpIcon />
        </Button>
        <Button
          aria-label={t("down", { step })}
          disabled={down === null}
          onClick={() => (down ? onChange(down) : undefined)}
          size="icon-sm"
          variant="ghost"
        >
          <ArrowDownIcon />
        </Button>
        <Button
          aria-label={t("remove", { step })}
          onClick={() => onChange(removeStep(draft, kind))}
          size="icon-sm"
          variant="ghost"
        >
          <TrashIcon />
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <FlowList edit={{ actions, gate: gateField, who: roleField }} flow={flow} steps={stepsOfContent(flow, draft)} />
      <p className="text-mute">{t("fixedHint")}</p>
      {missing.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {missing.map((kind: RunStepKind) => (
            <Button key={kind} onClick={() => onChange(addStep(flow, draft, kind))} size="sm" variant="outline">
              <PlusIcon />
              {t("addStep")}: {t(`runs:steps.${kind}`)}
            </Button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
