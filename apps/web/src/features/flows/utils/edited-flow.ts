import type { EditedFlow, FlowContent, FlowVersion } from "@szumworks/shared/schemas/flow";
import type { FlowStep, RunFlow } from "@szumworks/shared/types/flow";
import { builtInContent, isSameContent, stepsOf } from "@szumworks/shared/utils/flow";

/** The version new runs start with. */
export function currentVersion({ flow, versions }: EditedFlow): FlowVersion {
  const [current] = versions;
  return current ?? { content: builtInContent(flow), createdAt: null, version: 0 };
}

/** A restored built-in version has a number of its own, so only the content tells. */
export function isChanged(edited: EditedFlow): boolean {
  return !isSameContent(currentVersion(edited).content, builtInContent(edited.flow));
}

export function stepsOfContent(flow: RunFlow, content: FlowContent): ReadonlyArray<FlowStep> {
  return stepsOf({ flow, flowPlan: { ...content, version: 0 } });
}
