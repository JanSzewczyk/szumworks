import { Card, CardContent, CardHeader, CardTitle } from "@szum-tech/design-system";
import type { FlowContent } from "@szumworks/shared/schemas/flow";
import type { RunFlow, RunStepKind } from "@szumworks/shared/types/flow";
import * as React from "react";
import { flushSync } from "react-dom";
import { useTranslation } from "react-i18next";

import { stepsOfContent } from "../utils/edited-flow";
import { missingSteps, type StepPlace, stepBefore, stepPlaces } from "../utils/flow-edit";
import { focusPlace, focusStep } from "../utils/graph-focus";
import { AddStep } from "./add-step";
import { LazyFlowGraph } from "./lazy-flow-graph";
import { StepDetails } from "./step-details";
import { StepEditor } from "./step-editor";

type PanelPlaceProps = {
  /** The focus is on the graph and has to stay in sight. */
  isQuiet?: boolean;
  children: React.ReactNode;
};

/** Under the graph a panel can be out of sight when it opens. */
function PanelPlace({ isQuiet = false, children }: PanelPlaceProps) {
  const place = React.useRef<HTMLDivElement>(null);
  const [isScrolled] = React.useState(!isQuiet);
  React.useEffect(() => {
    if (isScrolled) place.current?.scrollIntoView({ block: "nearest" });
  }, [isScrolled]);

  return (
    <div className="scroll-my-18 @5xl:sticky @5xl:top-18 @5xl:w-75 @5xl:shrink-0" ref={place}>
      {children}
    </div>
  );
}

type FlowGraphViewProps = {
  flow: RunFlow;
  content: FlowContent;
  /** Ignored when the flow does not have it. */
  step: RunStepKind | undefined;
  onStepChange(step: RunStepKind | undefined): void;
  /** Without it the flow is only read. `said` is for screen readers. */
  onChange?: ((content: FlowContent, said?: string) => void) | undefined;
  /** Takes the place of the panel while nothing is selected. */
  settings?: React.ReactNode;
};

/** A flow as a graph, with a panel about what is selected on it: beside the graph, or below it where there is no room. */
export function FlowGraphView({ flow, content, step: asked, onStepChange, onChange, settings }: FlowGraphViewProps) {
  const { t } = useTranslation(["flows", "runs"]);
  const graph = React.useRef<HTMLDivElement>(null);
  /** The step before the "+" that is open. */
  const [adding, setAdding] = React.useState<RunStepKind>();
  /** The step that was added last, until something else is selected. */
  const [added, setAdded] = React.useState<RunStepKind>();
  const places = onChange ? stepPlaces(flow, content, missingSteps(flow, content)) : [];
  const place = places.find(({ after }) => after === adding);
  const steps = stepsOfContent(flow, content);
  const step = place ? undefined : steps.find(({ kind }) => kind === asked);

  function select(kind: RunStepKind | undefined): void {
    setAdding(undefined);
    setAdded(undefined);
    onStepChange(kind);
  }

  function closeStep(kind: RunStepKind): void {
    select(undefined);
    focusStep(graph.current, kind);
  }

  function closePlace(after: RunStepKind): void {
    setAdding(undefined);
    focusPlace(graph.current, after);
  }

  function add({ content: next, kind }: StepPlace["options"][number], after: RunStepKind): void {
    /** The focus can only go to what is already drawn. */
    flushSync(() => {
      onChange?.(next, t("added", { before: t(`runs:steps.${after}`), step: t(`runs:steps.${kind}`) }));
      setAdding(undefined);
      setAdded(kind);
    });
    onStepChange(kind);
    focusStep(graph.current, kind);
  }

  function panel(): React.ReactNode {
    if (place) {
      const { after } = place;
      return (
        <PanelPlace key={`place-${after}`}>
          <AddStep flow={flow} onAdd={(option) => add(option, after)} onClose={() => closePlace(after)} place={place} />
        </PanelPlace>
      );
    }
    if (step) {
      const { kind } = step;
      const before = stepBefore(flow, content, kind);
      return (
        <PanelPlace isQuiet={kind === added} key={kind}>
          {onChange ? (
            <StepEditor
              draft={content}
              flow={flow}
              onChange={onChange}
              onClose={() => closeStep(kind)}
              onRemoved={() => {
                onStepChange(undefined);
                if (before) focusPlace(graph.current, before);
              }}
              step={step}
            />
          ) : (
            <StepDetails flow={flow} onClose={() => closeStep(kind)} step={step} />
          )}
        </PanelPlace>
      );
    }
    return settings ? (
      <Card className="@5xl:sticky @5xl:top-18 @5xl:w-75 @5xl:shrink-0">
        <CardHeader>
          <CardTitle>
            <h2>{t("wholeFlow")}</h2>
          </CardTitle>
        </CardHeader>
        <CardContent>{settings}</CardContent>
      </Card>
    ) : null;
  }

  return (
    <div className="@container">
      <div
        className="flex flex-col gap-6 @5xl:flex-row @5xl:items-start"
        onKeyDown={(event) => {
          if (event.key === "Escape" && place) closePlace(place.after);
        }}
      >
        <div className="min-w-0 @5xl:flex-1" ref={graph}>
          <LazyFlowGraph
            adding={place?.after}
            flow={flow}
            isEdited={onChange !== undefined}
            onAdd={(after) => {
              if (after === place?.after) return closePlace(after);
              setAdding(after);
              setAdded(undefined);
              if (asked) onStepChange(undefined);
            }}
            onSelect={select}
            places={places}
            selected={step?.kind}
            steps={steps}
          />
        </div>
        {panel()}
      </div>
    </div>
  );
}
