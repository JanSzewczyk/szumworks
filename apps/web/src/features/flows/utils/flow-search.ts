import { RunStepKind } from "@szumworks/shared/types/flow";

const FLOW_VIEWS = ["graph", "list"] as const;

export type FlowView = (typeof FLOW_VIEWS)[number];

/** What the address of a flow says about its page. Without a view the width of the window decides. */
export type FlowSearch = { step?: RunStepKind | undefined; view?: FlowView | undefined };

export function parseFlowView(value: unknown): FlowView | undefined {
  return FLOW_VIEWS.find((view) => view === value);
}

export function parseFlowSearch(search: Record<string, unknown>): FlowSearch {
  const step = Object.values(RunStepKind).find((kind) => kind === search.step);
  const view = parseFlowView(search.view);
  return { ...(step ? { step } : {}), ...(view ? { view } : {}) };
}
