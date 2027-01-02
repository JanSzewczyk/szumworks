import { cn } from "@szum-tech/design-system/utils";
import { BaseEdge, type Edge, EdgeLabelRenderer, type EdgeProps } from "@xyflow/react";
import { useTranslation } from "react-i18next";

import type { GraphLine } from "../utils/flow-graph";

export type LineEdge = Edge<{ line: GraphLine }, "line">;

/** How far above the steps the way from the repair step joins the way forward, whose arrow then serves both. */
const JOIN = 22;

type LineEnds = Pick<EdgeProps, "sourceX" | "sourceY" | "targetX" | "targetY">;

/** Nodes stand where the layout has put them, so `turnX` is in the same coordinates as the ends. */
function pathOf(line: GraphLine, { sourceX, sourceY, targetX, targetY }: LineEnds): string {
  const from = `M ${sourceX} ${sourceY}`;
  if (line.kind === "return" && line.turnX !== null) {
    if (line.isBranch) return `${from} H ${line.turnX}`;
    return `${from} H ${line.turnX} V ${targetY}${line.targetSide === "right" ? ` H ${targetX}` : ""}`;
  }
  if (line.sourceSide === "top") return `${from} V ${Math.min(sourceY, targetY) - JOIN} H ${targetX}`;
  return `${from} L ${targetX} ${targetY}`;
}

/** Above a straight line, next to where the other ones run up. */
function labelTransform(line: GraphLine, { sourceX, sourceY, targetX, targetY }: LineEnds): string {
  if (line.kind !== "return" || line.turnX === null) {
    return `translate(${(sourceX + targetX) / 2}px, ${sourceY - 4}px) translate(-50%, -100%)`;
  }
  const y = line.targetSide === "right" ? (sourceY + targetY) / 2 : targetY + 32;
  return `translate(${line.turnX + 12}px, ${y}px) translateY(-50%)`;
}

function Line({ data, markerEnd, sourceX, sourceY, targetX, targetY }: EdgeProps<LineEdge>) {
  const { t } = useTranslation("flows");
  if (!data) return null;
  const { line } = data;
  const ends = { sourceX, sourceY, targetX, targetY };
  const isBranch = line.kind === "return" && line.isBranch;
  const isJoining = isBranch || line.sourceSide === "top";

  return (
    <>
      <BaseEdge
        className={cn(line.kind !== "forward" && "[stroke-dasharray:5_4]")}
        markerEnd={isJoining ? undefined : markerEnd}
        path={pathOf(line, ends)}
      />
      {line.kind === "return" && !isBranch ? (
        <EdgeLabelRenderer>
          <span
            aria-hidden
            className="text-body-xs text-muted-foreground absolute top-0 left-0 whitespace-nowrap"
            /* szum-ds-ignore no-inline-style -- the place comes from the layout */
            style={{ transform: labelTransform(line, ends) }}
          >
            {line.turnX === null ? t("lines.fails") : t("lines.sentBack")}
          </span>
        </EdgeLabelRenderer>
      ) : null}
    </>
  );
}

export const edgeTypes = { line: Line };
