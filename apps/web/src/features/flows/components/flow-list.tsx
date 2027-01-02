import {
  Item,
  ItemContent,
  ItemDescription,
  ItemFooter,
  ItemGroup,
  ItemSeparator,
  ItemTitle,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@szum-tech/design-system";
import type { FlowStep, RunFlow } from "@szumworks/shared/types/flow";
import * as React from "react";
import { useTranslation } from "react-i18next";

import { backText, gateText, whenText, whoText } from "../utils/step-text";
import { useIsNarrow } from "../utils/use-is-narrow";
import { StepIcon } from "./step-icon";

type FlowListProps = {
  flow: RunFlow;
  steps: ReadonlyArray<FlowStep>;
  /** Controls in the place of what can be changed; `null` leaves the text. What cannot be changed here is left out. */
  edit?: {
    actions(step: FlowStep): React.ReactNode;
    gate(step: FlowStep): React.ReactNode;
    who(step: FlowStep): React.ReactNode;
  };
};

function StepTable({ flow, steps, edit }: FlowListProps) {
  const { t } = useTranslation(["flows", "runs"]);

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>{t("columns.step")}</TableHead>
          <TableHead>{t("columns.who")}</TableHead>
          {edit ? null : <TableHead>{t("columns.when")}</TableHead>}
          <TableHead>{t("columns.gate")}</TableHead>
          {edit ? <TableHead /> : <TableHead>{t("columns.back")}</TableHead>}
        </TableRow>
      </TableHeader>
      <TableBody>
        {steps.map((step) => (
          <TableRow data-step={step.kind} key={step.kind}>
            <TableCell className="whitespace-normal">{t(`runs:steps.${step.kind}`)}</TableCell>
            <TableCell>{edit?.who(step) ?? whoText(step)}</TableCell>
            {edit ? null : <TableCell className="whitespace-normal">{whenText(step)}</TableCell>}
            <TableCell className="whitespace-normal">{edit?.gate(step) ?? gateText(flow, step) ?? "–"}</TableCell>
            {edit ? (
              <TableCell>{edit.actions(step)}</TableCell>
            ) : (
              <TableCell className="whitespace-normal">{backText(step) ?? "–"}</TableCell>
            )}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function StepRow({ flow, step, edit }: Omit<FlowListProps, "steps"> & { step: FlowStep }) {
  const { t } = useTranslation("runs");
  const who = edit?.who(step) ?? null;
  const gate = edit?.gate(step) ?? null;
  const actions = edit?.actions(step) ?? null;
  const hasControls = [who, gate, actions].some((control) => control !== null);
  const lines = [
    [who !== null ? null : whoText(step), edit ? null : whenText(step)],
    [gate !== null ? null : gateText(flow, step), edit ? null : backText(step)]
  ].map((texts) => texts.filter((text) => text !== null).join(" · "));

  return (
    <Item className="items-start px-0" data-step={step.kind} role="listitem">
      <StepIcon step={step} />
      <ItemContent>
        <ItemTitle>{t(`steps.${step.kind}`)}</ItemTitle>
        {lines.map((line) =>
          line === "" ? null : (
            <ItemDescription className="line-clamp-none" key={line}>
              {line}
            </ItemDescription>
          )
        )}
      </ItemContent>
      {hasControls ? (
        <ItemFooter className="flex-wrap justify-start">
          {who}
          {gate}
          {actions}
        </ItemFooter>
      ) : null}
    </Item>
  );
}

/** The steps of a flow as the engine goes through them: a table, or one under another where a table does not fit. */
export function FlowList({ flow, steps, edit }: FlowListProps) {
  const isNarrow = useIsNarrow();

  if (!isNarrow) return <StepTable edit={edit} flow={flow} steps={steps} />;
  return (
    <ItemGroup className="gap-0">
      {steps.map((step, index) => (
        <React.Fragment key={step.kind}>
          {index > 0 ? <ItemSeparator className="my-0" decorative /> : null}
          <StepRow edit={edit} flow={flow} step={step} />
        </React.Fragment>
      ))}
    </ItemGroup>
  );
}
