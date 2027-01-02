import { Badge, Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@szum-tech/design-system";
import type { EditedFlow } from "@szumworks/shared/schemas/flow";
import { RunFlow } from "@szumworks/shared/types/flow";
import { Link } from "@tanstack/react-router";
import { ChevronRightIcon } from "lucide-react";
import * as React from "react";
import { useTranslation } from "react-i18next";

import { flowName } from "~/utils/flow-name";

import { useFlows } from "../queries/use-flows";
import { currentVersion, isChanged } from "../utils/edited-flow";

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

function FlowItem({ edited }: { edited: EditedFlow }) {
  const { t } = useTranslation("flows");
  const { flow } = edited;

  return (
    <div role="listitem">
      <Item asChild className="flex-nowrap" variant="outline">
        <Link params={{ flowId: flow }} to="/flows/$flowId">
          <ItemContent className="min-w-0">
            <ItemTitle className="flex-wrap">
              {flowName(flow)}
              {isChanged(edited) ? <Badge variant="outline">{t("changed")}</Badge> : null}
            </ItemTitle>
            <ItemDescription className="line-clamp-none">{t(`about.${flow}`)}</ItemDescription>
          </ItemContent>
          <ItemActions className="text-mute shrink-0">
            {t("stepCount", { count: currentVersion(edited).content.steps.length })}
            <ChevronRightIcon className="size-4" />
          </ItemActions>
        </Link>
      </Item>
    </div>
  );
}

type FlowGroupProps = {
  title: string;
  flows: ReadonlyArray<RunFlow>;
  edited: ReadonlyArray<EditedFlow>;
};

function FlowGroup({ title, flows, edited }: FlowGroupProps) {
  const id = React.useId();

  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-heading-h3" id={id}>
        {title}
      </h2>
      <ItemGroup aria-labelledby={id} className="gap-2">
        {flows.map((flow) => (
          <FlowItem edited={edited.find((item) => item.flow === flow) ?? { flow, versions: [] }} key={flow} />
        ))}
      </ItemGroup>
    </section>
  );
}

/** Every flow the engine can execute, as the user has set it. */
export function FlowsPage() {
  const { t } = useTranslation("flows");
  const flows = useFlows();

  return (
    <>
      <div className="flex flex-col gap-2">
        <h1 className="text-heading-h1">{t("title")}</h1>
        <p className="text-mute">{t("hint")}</p>
      </div>
      <FlowGroup edited={flows} flows={FLOW_GROUPS.tasks} title={t("groups.tasks")} />
      <FlowGroup edited={flows} flows={FLOW_GROUPS.upkeep} title={t("groups.upkeep")} />
    </>
  );
}
