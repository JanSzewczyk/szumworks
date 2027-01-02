import { Button, Select, SelectContent, SelectItem } from "@szum-tech/design-system";
import type { FlowContent } from "@szumworks/shared/schemas/flow";
import { type FlowStep, type RunFlow, StepGate } from "@szumworks/shared/types/flow";
import type { MemberRole } from "@szumworks/shared/types/team";
import { rolesFor } from "@szumworks/shared/utils/flow";
import { ArrowDownIcon, ArrowUpIcon, TrashIcon } from "lucide-react";
import * as React from "react";
import { flushSync } from "react-dom";
import { useTranslation } from "react-i18next";

import { changeStep, moveStep, removeStep, stepBefore } from "../utils/flow-edit";

const BLOCKING = "blocking";

type StepFieldProps = {
  draft: FlowContent;
  step: FlowStep;
  className: string;
  onChange(draft: FlowContent): void;
};

/** Who does a step that more than one role can do. */
export function StepRoleField({ draft, step: { kind, role }, className, onChange }: StepFieldProps) {
  const { t } = useTranslation(["flows", "runs", "team"]);

  return (
    <Select
      aria-label={t("roleOf", { step: t(`runs:steps.${kind}`) })}
      className={className}
      onValueChange={(value) => onChange(changeStep(draft, kind, { role: value as MemberRole }))}
      value={role ?? ""}
    >
      <SelectContent>
        {rolesFor({ kind, role }).map((item) => (
          <SelectItem key={item} value={item}>
            {t(`team:roles.${item}`)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** Whether a verdict can send the change back. */
export function StepGateField({ draft, step: { gate, kind }, className, onChange }: StepFieldProps) {
  const { t } = useTranslation(["flows", "runs"]);

  return (
    <Select
      aria-label={t("gateOf", { step: t(`runs:steps.${kind}`) })}
      className={className}
      onValueChange={(value) => onChange(changeStep(draft, kind, { isBlocking: value === BLOCKING }))}
      value={gate === StepGate.REVIEW ? BLOCKING : "advice"}
    >
      <SelectContent>
        <SelectItem value={BLOCKING}>{t("blocking")}</SelectItem>
        <SelectItem value="advice">{t("advice")}</SelectItem>
      </SelectContent>
    </Select>
  );
}

type StepActionsProps = {
  flow: RunFlow;
  draft: FlowContent;
  step: FlowStep;
  /** `said` is for screen readers. */
  onChange(draft: FlowContent, said: string): void;
  /** The buttons are gone by then, so the focus has to go somewhere else. */
  onRemoved(): void;
  /** Words next to the icons, where there is room for them. */
  hasText?: boolean;
};

/** Moves and removes a step that is not fixed. */
export function StepActions({ flow, draft, step: { kind }, onChange, onRemoved, hasText = false }: StepActionsProps) {
  const { t } = useTranslation(["flows", "runs"]);
  const upButton = React.useRef<HTMLButtonElement>(null);
  const downButton = React.useRef<HTMLButtonElement>(null);
  const step = t(`runs:steps.${kind}`);
  const up = moveStep(flow, draft, kind, -1);
  const down = moveStep(flow, draft, kind, 1);

  function move(next: FlowContent | null, by: -1 | 1): void {
    if (!next) return;
    const before = stepBefore(flow, next, kind);
    /** The focus can only go to what is already drawn. */
    flushSync(() => onChange(next, before ? t("moved", { before: t(`runs:steps.${before}`), step }) : ""));
    /** A list loses the focus of a row it moves, and a step at the end of its way cannot be moved further. */
    const [pressed, other] = by === -1 ? [upButton, downButton] : [downButton, upButton];
    (pressed.current?.disabled ? other : pressed).current?.focus();
  }

  const look = hasText ? ({ variant: "outline" } as const) : ({ size: "icon-sm", variant: "ghost" } as const);

  return (
    <div className={hasText ? "grid grid-cols-2 gap-2" : "flex gap-1 lg:justify-end"}>
      <Button
        {...look}
        aria-label={t("up", { step })}
        disabled={up === null}
        onClick={() => move(up, -1)}
        ref={upButton}
      >
        <ArrowUpIcon />
        {hasText ? t("upShort") : null}
      </Button>
      <Button
        {...look}
        aria-label={t("down", { step })}
        disabled={down === null}
        onClick={() => move(down, 1)}
        ref={downButton}
      >
        <ArrowDownIcon />
        {hasText ? t("downShort") : null}
      </Button>
      <Button
        {...look}
        aria-label={t("remove", { step })}
        className={hasText ? "text-error hover:text-error col-span-2" : undefined}
        onClick={() => {
          flushSync(() => onChange(removeStep(draft, kind), t("removed", { step })));
          onRemoved();
        }}
      >
        <TrashIcon />
        {hasText ? t("removeShort") : null}
      </Button>
    </div>
  );
}
