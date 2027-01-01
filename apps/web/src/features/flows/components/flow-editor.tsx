import { Button, Select, SelectContent, SelectItem } from "@szum-tech/design-system";
import { MAX_FLOW_ROUNDS } from "@szumworks/shared/constants/flow";
import type { FlowContent } from "@szumworks/shared/schemas/flow";
import { type FlowStep, type RunFlow, type RunStepKind, StepGate } from "@szumworks/shared/types/flow";
import type { MemberRole } from "@szumworks/shared/types/team";
import { isOptionalStep, isSameContent, isVerdictStep, rolesFor } from "@szumworks/shared/utils/flow";
import { ArrowDownIcon, ArrowUpIcon, PlusIcon, TrashIcon } from "lucide-react";
import * as React from "react";
import { useTranslation } from "react-i18next";

import { SaveError } from "~/components/ui/save-error";
import { SelectField } from "~/components/ui/select-field";

import { addStep, changeStep, missingSteps, moveStep, removeStep } from "../utils/flow-edit";
import { FlowTable } from "./flow-table";

/** A select cannot hold an empty value. */
const FACTORY = "factory";
const BLOCKING = "blocking";

type FlowEditorProps = {
  flow: RunFlow;
  content: FlowContent;
  /** Why the last save was refused. */
  error?: string | undefined;
  pending: boolean;
  onCancel(): void;
  onSave(content: FlowContent): void;
};

/** A flow with what the user may change about it. Whatever protects the user has no controls. */
export function FlowEditor({ flow, content, error, pending, onCancel, onSave }: FlowEditorProps) {
  const { t } = useTranslation(["flows", "runs", "common", "team"]);
  const [draft, setDraft] = React.useState(content);
  const missing = missingSteps(flow, draft);

  function roleField({ kind, role }: FlowStep): React.ReactNode {
    const roles = rolesFor({ kind, role });
    return roles.length < 2 ? null : (
      <Select
        aria-label={t("roleOf", { step: t(`runs:steps.${kind}`) })}
        className="w-44"
        onValueChange={(value) => setDraft(changeStep(draft, kind, { role: value as MemberRole }))}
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
        onValueChange={(value) => setDraft(changeStep(draft, kind, { isBlocking: value === BLOCKING }))}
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
      <div className="flex justify-end gap-1">
        <Button
          aria-label={t("up", { step })}
          disabled={up === null}
          onClick={() => (up ? setDraft(up) : undefined)}
          size="icon-sm"
          variant="ghost"
        >
          <ArrowUpIcon />
        </Button>
        <Button
          aria-label={t("down", { step })}
          disabled={down === null}
          onClick={() => (down ? setDraft(down) : undefined)}
          size="icon-sm"
          variant="ghost"
        >
          <ArrowDownIcon />
        </Button>
        <Button
          aria-label={t("remove", { step })}
          onClick={() => setDraft(removeStep(draft, kind))}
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
      <FlowTable edit={{ actions, gate: gateField, who: roleField }} flow={flow} flowPlan={{ ...draft, version: 0 }} />
      <p className="text-mute">{t("fixedHint")}</p>
      {missing.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {missing.map((kind: RunStepKind) => (
            <Button key={kind} onClick={() => setDraft(addStep(flow, draft, kind))} size="sm" variant="outline">
              <PlusIcon />
              {t("addStep")}: {t(`runs:steps.${kind}`)}
            </Button>
          ))}
        </div>
      ) : null}
      <div className="max-w-xs">
        <SelectField
          label={t("rounds")}
          onValueChange={(value) => setDraft({ ...draft, maxFixRounds: value === FACTORY ? null : Number(value) })}
          options={[
            { label: t("roundsFactory"), value: FACTORY },
            ...Array.from({ length: MAX_FLOW_ROUNDS + 1 }, (_, rounds) => ({
              label: String(rounds),
              value: String(rounds)
            }))
          ]}
          value={draft.maxFixRounds === null ? FACTORY : String(draft.maxFixRounds)}
        />
      </div>
      <SaveError messages={[error]} title={t("notSaved")} />
      <div className="flex gap-2">
        <Button disabled={isSameContent(content, draft)} loading={pending} onClick={() => onSave(draft)}>
          {t("save")}
        </Button>
        <Button onClick={onCancel} variant="outline">
          {t("common:cancel")}
        </Button>
      </div>
    </div>
  );
}
