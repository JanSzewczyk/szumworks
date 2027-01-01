import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@szum-tech/design-system";
import { type FlowOfRun, type FlowStep, StepActor, StepEach } from "@szumworks/shared/types/flow";
import { isVerdictStep, stepsOf } from "@szumworks/shared/utils/flow";
import i18next from "i18next";
import type * as React from "react";
import { useTranslation } from "react-i18next";

function whoText({ actor, role }: FlowStep): string {
  if (actor === StepActor.USER) return i18next.t("flows:user");
  return role === null ? i18next.t("flows:engine") : i18next.t(`team:roles.${role}`);
}

function whenText({ each, isOnce, isParallel, isRepair }: FlowStep): string {
  if (isRepair) {
    return each === StepEach.MODULE ? i18next.t("flows:when.repairModule") : i18next.t("flows:when.repair");
  }
  if (isParallel) return i18next.t("flows:when.together");
  if (each !== StepEach.RUN) return i18next.t(`flows:when.${each}`);
  return isOnce ? i18next.t("flows:when.once") : i18next.t("flows:when.always");
}

function backText({ gate, returnsTo }: FlowStep): string {
  if (gate === null) return "–";
  return returnsTo === null
    ? i18next.t("flows:stops")
    : i18next.t("flows:backTo", { step: i18next.t(`runs:steps.${returnsTo}`) });
}

type FlowTableProps = FlowOfRun & {
  /** Controls in the place of what can be changed; `null` leaves the text. */
  edit?: {
    actions(step: FlowStep): React.ReactNode;
    gate(step: FlowStep): React.ReactNode;
    who(step: FlowStep): React.ReactNode;
  };
};

/** The steps of a flow as the engine goes through them. */
export function FlowTable({ flow, flowPlan, edit }: FlowTableProps) {
  const { t } = useTranslation(["flows", "runs"]);

  function gateText({ gate, kind }: FlowStep): string {
    if (gate !== null) return t(`gates.${gate}`);
    return isVerdictStep(flow, kind) ? t("advice") : "–";
  }

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>{t("columns.step")}</TableHead>
          <TableHead>{t("columns.who")}</TableHead>
          <TableHead>{t("columns.when")}</TableHead>
          <TableHead>{t("columns.gate")}</TableHead>
          <TableHead>{t("columns.back")}</TableHead>
          {edit ? <TableHead /> : null}
        </TableRow>
      </TableHeader>
      <TableBody>
        {stepsOf({ flow, flowPlan }).map((step) => (
          <TableRow key={step.kind}>
            <TableCell className="whitespace-normal">{t(`runs:steps.${step.kind}`)}</TableCell>
            <TableCell>{edit?.who(step) ?? whoText(step)}</TableCell>
            <TableCell className="whitespace-normal">{whenText(step)}</TableCell>
            <TableCell className="whitespace-normal">{edit?.gate(step) ?? gateText(step)}</TableCell>
            <TableCell className="whitespace-normal">{backText(step)}</TableCell>
            {edit ? <TableCell className="text-right">{edit.actions(step)}</TableCell> : null}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
