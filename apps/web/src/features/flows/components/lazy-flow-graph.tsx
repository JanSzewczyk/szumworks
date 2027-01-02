import { Skeleton } from "@szum-tech/design-system";
import * as React from "react";

import { flowGraph, GRAPH_PADDING } from "../utils/flow-graph";

/** The graph library is heavy, so it and its stylesheet come only when a graph is drawn. */
const FlowGraph = React.lazy(() => import("./flow-graph").then((module) => ({ default: module.FlowGraph })));

type FlowGraphProps = React.ComponentProps<typeof FlowGraph>;

/** As high as the graph that takes its place. */
export function FlowGraphSkeleton({ steps, atOnce }: Pick<FlowGraphProps, "atOnce" | "steps">) {
  const { height } = flowGraph(steps, atOnce);

  return (
    <div className="border-border rounded border">
      <Skeleton
        /* szum-ds-ignore no-inline-style -- the height comes from the layout */
        style={{ height: height + 2 * GRAPH_PADDING }}
      />
    </div>
  );
}

export function LazyFlowGraph(props: FlowGraphProps) {
  return (
    <React.Suspense fallback={<FlowGraphSkeleton atOnce={props.atOnce} steps={props.steps} />}>
      <FlowGraph {...props} />
    </React.Suspense>
  );
}
