import "@xyflow/react/dist/style.css";

import type { FlowStep, RunFlow, RunStepKind } from "@szumworks/shared/types/flow";
import { isOptionalStep } from "@szumworks/shared/utils/flow";
import { MarkerType, ReactFlow } from "@xyflow/react";
import { useTranslation } from "react-i18next";

import { flowName } from "~/utils/flow-name";
import type { StepPlace } from "../utils/flow-edit";
import { type FlowGraphModel, flowGraph, GRAPH_PADDING, type GraphItem, type GraphLine } from "../utils/flow-graph";
import { placeId } from "../utils/graph-focus";
import { Line, type LineEdge } from "./flow-line";
import {
  Frame,
  type FrameNode,
  Mark,
  type MarkNode,
  Place,
  type PlaceNode,
  StepCard,
  type StepNode
} from "./flow-nodes";

const nodeTypes = { frame: Frame, mark: Mark, place: Place, step: StepCard };
const edgeTypes = { line: Line };

const VIEWPORT = { x: GRAPH_PADDING, y: GRAPH_PADDING, zoom: 1 };

const PLACE_SIZE = 28;

/** The library describes every node in English, also the ones with nothing to do in them. */
const PLAIN = { "aria-describedby": undefined, "aria-roledescription": undefined };

function nodeOf(
  item: GraphItem,
  {
    columnX,
    flow,
    isEdited,
    selected
  }: { columnX: number; flow: RunFlow; isEdited: boolean; selected: RunStepKind | undefined }
): StepNode | FrameNode | MarkNode {
  const { height, id, width, x, y } = item;
  const box = {
    height,
    id,
    /** Without it a new node object loses its lines until it is measured again. */
    measured: { height, width },
    position: { x, y },
    width
  };
  const still = { ...box, domAttributes: PLAIN, focusable: false, selectable: false };
  switch (item.type) {
    case "frame":
      return { ...still, data: { frame: item.frame, middleX: columnX - x }, type: "frame", zIndex: -1 };
    case "mark":
      return { ...still, data: { flow, mark: item.mark }, type: "mark" };
    default: {
      const isSelected = item.step.kind === selected;
      return {
        ...box,
        ariaRole: "button",
        className: "outline-ring scroll-my-18 rounded outline-offset-4 focus-visible:outline-2",
        data: { flow, isLocked: isEdited && !isOptionalStep(item.step.kind), step: item.step },
        domAttributes: { "aria-pressed": isSelected, "aria-roledescription": undefined },
        selected: isSelected,
        type: "step"
      };
    }
  }
}

/** A place that has no way of its own, next to a step that runs at the same time as another one, is left out. */
function placeNodeOf(
  { after, before }: StepPlace,
  { columnX, ways }: FlowGraphModel,
  { adding, onAdd }: Pick<FlowGraphProps, "adding" | "onAdd">
): Array<PlaceNode> {
  const way = ways.find((item) => item.before === before);
  if (!way) return [];
  return [
    {
      data: { after, isOpen: after === adding, onOpen: () => onAdd?.(after) },
      domAttributes: PLAIN,
      focusable: false,
      height: PLACE_SIZE,
      id: placeId(after),
      measured: { height: PLACE_SIZE, width: PLACE_SIZE },
      position: { x: columnX - PLACE_SIZE / 2, y: way.y - PLACE_SIZE / 2 },
      selectable: false,
      type: "place",
      width: PLACE_SIZE
    }
  ];
}

function edgeOf(line: GraphLine): LineEdge {
  const { id, source, sourceSide, target, targetSide } = line;
  return {
    data: { line },
    /** Each step says by itself where it sends the run back and whether it can end it. */
    domAttributes: { "aria-hidden": true },
    focusable: false,
    id,
    markerEnd: { height: 16, type: MarkerType.ArrowClosed, width: 16 },
    selectable: false,
    source,
    sourceHandle: sourceSide,
    target,
    targetHandle: targetSide,
    type: "line"
  };
}

type FlowGraphProps = {
  flow: RunFlow;
  steps: ReadonlyArray<FlowStep>;
  /** Groups of steps that run at the same time. */
  atOnce?: ReadonlyArray<ReadonlyArray<RunStepKind>>;
  selected: RunStepKind | undefined;
  onSelect(kind: RunStepKind | undefined): void;
  /** Marks the steps that cannot be removed or moved. */
  isEdited?: boolean;
  /** Where a step can be added. */
  places?: ReadonlyArray<StepPlace>;
  /** The step before the place that is open. */
  adding?: RunStepKind | undefined;
  onAdd?(after: RunStepKind): void;
};

/** A flow as a picture in its real size: nothing in it moves, and a narrow place scrolls sideways. */
export function FlowGraph({
  flow,
  steps,
  atOnce,
  selected,
  onSelect,
  isEdited = false,
  places = [],
  adding,
  onAdd
}: FlowGraphProps) {
  const { t } = useTranslation("flows");
  const graph = flowGraph(steps, atOnce);
  const { columnX, height, items, lines, width } = graph;
  /** The order of the keyboard and of screen readers: down the picture. */
  const nodes = [
    ...items.map((item) => nodeOf(item, { columnX, flow, isEdited, selected })),
    ...places.flatMap((place) => placeNodeOf(place, graph, { adding, onAdd }))
  ].toSorted((a, b) => a.position.y - b.position.y || a.position.x - b.position.x);

  return (
    <div className="border-border bg-background overflow-x-auto rounded border">
      <div
        className="mx-auto"
        /* szum-ds-ignore no-inline-style -- the size comes from the layout */
        style={{ height: height + 2 * GRAPH_PADDING, width: width + 2 * GRAPH_PADDING }}
      >
        <ReactFlow
          aria-label={t("graph", { flow: flowName(flow) })}
          ariaLabelConfig={{ "node.a11yDescription.default": t("graphHint") }}
          autoPanOnNodeFocus={false}
          className="[&_.react-flow\_\_attribution_a]:text-muted-foreground [--xy-attribution-background-color:transparent] [--xy-background-color:transparent] [--xy-edge-stroke-width:1.25] [--xy-edge-stroke:var(--color-muted-foreground)] [&_.react-flow\_\_pane]:touch-auto"
          defaultMarkerColor={null}
          defaultViewport={VIEWPORT}
          deleteKeyCode={null}
          edges={lines.map(edgeOf)}
          edgeTypes={edgeTypes}
          multiSelectionKeyCode={null}
          nodes={nodes}
          nodesConnectable={false}
          nodesDraggable={false}
          nodeTypes={nodeTypes}
          onKeyDownCapture={(event) => {
            /** Only the steps: what else stands in the graph keeps its keys. */
            if (!(event.target instanceof Element && event.target.matches(".react-flow__node"))) return;
            /** Space selects a step; without this it also scrolls the page. */
            if (event.key === " ") event.preventDefault();
            /** The library would select the step that has the focus when another one is selected. */
            if (event.key === "Escape") {
              event.stopPropagation();
              if (selected || adding) onSelect(undefined);
            }
          }}
          onNodesChange={(changes) => {
            const selections = changes.getByType("select");
            if (selections.length === 0) return;
            const picked = selections.find((change) => change.selected);
            onSelect(steps.find(({ kind }) => kind === picked?.id)?.kind);
          }}
          panActivationKeyCode={null}
          panOnDrag={false}
          preventScrolling={false}
          selectionKeyCode={null}
          zoomActivationKeyCode={null}
          zoomOnDoubleClick={false}
          zoomOnPinch={false}
          zoomOnScroll={false}
        />
      </div>
    </div>
  );
}
