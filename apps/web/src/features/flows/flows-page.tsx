import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@szum-tech/design-system";
import { FLOWS, type FlowStep, RunFlow, StepActor, StepEach } from "@szumworks/shared/flow";
import i18next from "i18next";
import { useTranslation } from "react-i18next";

/** Object keys are kept sorted by Biome and say nothing about the order on screen. */
const FLOW_ORDER: ReadonlyArray<RunFlow> = [
  RunFlow.FEATURE,
  RunFlow.MODULES,
  RunFlow.TASK,
  RunFlow.DEPENDENCIES,
  RunFlow.DEAD_CODE,
  RunFlow.COVERAGE,
  RunFlow.REPOSITORY,
  RunFlow.TRIAGE
];

function flowName(flow: RunFlow): string {
  switch (flow) {
    case RunFlow.FEATURE:
    case RunFlow.MODULES:
    case RunFlow.TASK:
      return i18next.t(`flows:names.${flow}`);
    default:
      return i18next.t(`schedule:routines.${flow}.title`);
  }
}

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

type FlowTableProps = {
  flow: RunFlow;
};

function FlowTable({ flow }: FlowTableProps) {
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
        </TableRow>
      </TableHeader>
      <TableBody>
        {FLOWS[flow].map((step) => (
          <TableRow key={step.kind}>
            <TableCell className="whitespace-normal">{t(`runs:steps.${step.kind}`)}</TableCell>
            <TableCell>{whoText(step)}</TableCell>
            <TableCell className="whitespace-normal">{whenText(step)}</TableCell>
            <TableCell className="whitespace-normal">{step.gate === null ? "–" : t(`gates.${step.gate}`)}</TableCell>
            <TableCell className="whitespace-normal">{backText(step)}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

/** The steps and gates of every flow, read from the definition the engine executes. */
export function FlowsPage() {
  const { t } = useTranslation("flows");

  return (
    <>
      <div className="flex flex-col gap-2">
        <h1 className="text-heading-h1">{t("title")}</h1>
        <p className="text-mute">{t("hint")}</p>
      </div>
      <Accordion collapsible defaultValue={RunFlow.FEATURE} type="single">
        {FLOW_ORDER.map((flow) => (
          <AccordionItem key={flow} value={flow}>
            <AccordionTrigger>{flowName(flow)}</AccordionTrigger>
            <AccordionContent className="flex flex-col gap-4">
              <p className="text-body-default">{t(`about.${flow}`)}</p>
              <FlowTable flow={flow} />
            </AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </>
  );
}
