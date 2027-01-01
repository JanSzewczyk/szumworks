import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@szum-tech/design-system";
import type { EditedFlow } from "@szumworks/shared/schemas/flow";
import { RunFlow } from "@szumworks/shared/types/flow";
import { useTranslation } from "react-i18next";

import { flowName } from "~/utils/flow-name";

import { FlowView } from "../components/flow-view";

/** Object keys are kept sorted by Biome and say nothing about the order on screen. */
const FLOW_GROUPS = {
  tasks: [RunFlow.FEATURE, RunFlow.MODULES, RunFlow.TASK],
  upkeep: [
    RunFlow.DISCOVERY,
    RunFlow.DEPENDENCIES,
    RunFlow.DEV_TOOLS,
    RunFlow.DEAD_CODE,
    RunFlow.COVERAGE,
    RunFlow.REPOSITORY,
    RunFlow.TRIAGE
  ]
} as const;

type FlowGroupProps = {
  title: string;
  flows: ReadonlyArray<RunFlow>;
  edited: ReadonlyArray<EditedFlow>;
  /** Opened from the start. */
  open?: RunFlow;
};

function FlowGroup({ title, flows, edited, open }: FlowGroupProps) {
  const { t } = useTranslation("flows");

  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-heading-h3">{title}</h2>
      <Accordion collapsible defaultValue={open} type="single">
        {flows.map((flow) => (
          <AccordionItem key={flow} value={flow}>
            <AccordionTrigger>{flowName(flow)}</AccordionTrigger>
            <AccordionContent className="flex flex-col gap-4">
              <p className="text-body-default">{t(`about.${flow}`)}</p>
              <FlowView flow={flow} versions={edited.find((item) => item.flow === flow)?.versions ?? []} />
            </AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </section>
  );
}

type FlowsPageProps = {
  flows: ReadonlyArray<EditedFlow>;
};

/** The steps and gates of every flow, from the definition the engine executes, and what the user has made of it. */
export function FlowsPage({ flows }: FlowsPageProps) {
  const { t } = useTranslation("flows");

  return (
    <>
      <div className="flex flex-col gap-2">
        <h1 className="text-heading-h1">{t("title")}</h1>
        <p className="text-mute">{t("hint")}</p>
      </div>
      <FlowGroup edited={flows} flows={FLOW_GROUPS.tasks} open={RunFlow.FEATURE} title={t("groups.tasks")} />
      <FlowGroup edited={flows} flows={FLOW_GROUPS.upkeep} title={t("groups.upkeep")} />
    </>
  );
}
