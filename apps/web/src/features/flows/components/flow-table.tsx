import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@szum-tech/design-system";
import type { FlowOfRun, FlowStep } from "@szumworks/shared/types/flow";
import { stepsOf } from "@szumworks/shared/utils/flow";
import type * as React from "react";
import { useTranslation } from "react-i18next";

import { backText, gateText, whenText, whoText } from "../utils/step-text";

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
            <TableCell className="whitespace-normal">{edit?.gate(step) ?? gateText(flow, step) ?? "–"}</TableCell>
            <TableCell className="whitespace-normal">{backText(step) ?? "–"}</TableCell>
            {edit ? <TableCell className="text-right">{edit.actions(step)}</TableCell> : null}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
