import type { EditedFlow, FlowContent } from "@szumworks/shared/schemas/flow";
import { RunFlow, RunStepKind } from "@szumworks/shared/types/flow";
import { builtInContent } from "@szumworks/shared/utils/flow";
import { queryClient } from "~/lib/query-client";
import { flowsQueryOptions } from "../api/query-options";

export const BUILT_IN: ReadonlyArray<EditedFlow> = Object.values(RunFlow).map((flow) => ({
  flow,
  versions: [{ content: builtInContent(flow), createdAt: null, version: 0 }]
}));

const TASK = builtInContent(RunFlow.TASK);

/** The task without its tests and with two rounds of fixes. */
export const SHORTER: FlowContent = {
  maxFixRounds: 2,
  steps: TASK.steps.filter(({ kind }) => kind !== RunStepKind.TESTS)
};

/** The flows with these versions of the task saved, newest first. */
export function withTask(...contents: ReadonlyArray<FlowContent>): ReadonlyArray<EditedFlow> {
  const saved = contents.map((content, index) => ({
    content,
    createdAt: "2026-03-02T10:00:00.000Z",
    version: contents.length - index
  }));
  return BUILT_IN.map((item) =>
    item.flow === RunFlow.TASK ? { ...item, versions: [...saved, ...item.versions] } : item
  );
}

/** What the loader of the page would have fetched. */
export function loadFlows(flows: ReadonlyArray<EditedFlow>): void {
  queryClient.setQueryData(flowsQueryOptions().queryKey, [...flows]);
}

/** The graph comes in its own file. On a slow computer that takes longer than a test waits for an element. */
export async function loadFlowGraph(): Promise<void> {
  await import("../components/flow-graph");
}
