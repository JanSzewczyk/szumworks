import { Badge, Button, Tabs, TabsContent, TabsList, TabsTrigger } from "@szum-tech/design-system";
import type { RunStepKind } from "@szumworks/shared/types/flow";
import { isEditableFlow } from "@szumworks/shared/utils/flow";
import { Link } from "@tanstack/react-router";
import { PencilIcon } from "lucide-react";
import * as React from "react";
import { useTranslation } from "react-i18next";

import { flowName } from "~/utils/flow-name";

import { FlowList } from "../components/flow-list";
import { LazyFlowGraph } from "../components/lazy-flow-graph";
import { StepDetails } from "../components/step-details";
import { useFlow } from "../queries/use-flow";
import { currentVersion, isChanged, stepsOfContent } from "../utils/edited-flow";
import { type FlowView, parseFlowView } from "../utils/flow-search";
import { useIsNarrow } from "../utils/use-is-narrow";

/** Under the graph the details can be out of sight when a step is selected. */
function DetailsPlace({ children }: { children: React.ReactNode }) {
  const place = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    place.current?.scrollIntoView({ block: "nearest" });
  }, []);

  return (
    <div className="scroll-my-18 @5xl:sticky @5xl:top-18 @5xl:w-75 @5xl:shrink-0" ref={place}>
      {children}
    </div>
  );
}

type FlowPageProps = {
  flowId: string;
  /** Ignored when the flow does not have it. */
  step: RunStepKind | undefined;
  /** Without one the width of the window decides. */
  view: FlowView | undefined;
  /** Shown when there is no such flow. */
  fallback: React.ReactNode;
  onStepChange(step: RunStepKind | undefined): void;
  onViewChange(view: FlowView | undefined): void;
};

/** A flow as new runs go through it. */
export function FlowPage({ flowId, step: asked, view, fallback, onStepChange, onViewChange }: FlowPageProps) {
  const { t } = useTranslation("flows");
  const isNarrow = useIsNarrow();
  const edited = useFlow(flowId);
  const graph = React.useRef<HTMLDivElement>(null);
  if (!edited) return fallback;

  const { flow } = edited;
  const { content } = currentVersion(edited);
  const steps = stepsOfContent(flow, content);
  const step = steps.find(({ kind }) => kind === asked);

  function closeDetails(kind: RunStepKind): void {
    onStepChange(undefined);
    graph.current?.querySelector<HTMLElement>(`[data-id="${kind}"]`)?.focus();
  }

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-heading-h1">{flowName(flow)}</h1>
            {isChanged(edited) ? <Badge variant="outline">{t("changed")}</Badge> : null}
          </div>
          <p className="text-mute">{t(`about.${flow}`)}</p>
          {content.maxFixRounds === null ? null : (
            <p className="text-mute">{t("roundsIs", { rounds: content.maxFixRounds })}</p>
          )}
        </div>
        {isEditableFlow(flow) ? (
          <Button asChild variant="outline">
            <Link params={{ flowId }} to="/flows/$flowId/edit">
              <PencilIcon />
              {t("edit")}
            </Link>
          </Button>
        ) : null}
      </div>
      <Tabs
        className="gap-6"
        onValueChange={(value) => onViewChange(parseFlowView(value))}
        value={view ?? (isNarrow ? "list" : "graph")}
      >
        <TabsList>
          <TabsTrigger value="graph">{t("views.graph")}</TabsTrigger>
          <TabsTrigger value="list">{t("views.list")}</TabsTrigger>
        </TabsList>
        <TabsContent className="@container" value="graph">
          <div className="flex flex-col gap-6 @5xl:flex-row @5xl:items-start">
            <div className="min-w-0 @5xl:flex-1" ref={graph}>
              <LazyFlowGraph flow={flow} onSelect={onStepChange} selected={step?.kind} steps={steps} />
            </div>
            {step ? (
              <DetailsPlace key={step.kind}>
                <StepDetails flow={flow} onClose={() => closeDetails(step.kind)} step={step} />
              </DetailsPlace>
            ) : null}
          </div>
        </TabsContent>
        <TabsContent value="list">
          <FlowList flow={flow} steps={steps} />
        </TabsContent>
      </Tabs>
    </>
  );
}
