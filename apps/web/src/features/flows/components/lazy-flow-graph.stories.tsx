import { FLOWS } from "@szumworks/shared/constants/flow";
import { RunFlow } from "@szumworks/shared/types/flow";
import { expect, fn } from "storybook/test";
import preview from "#.storybook/preview";

import { loadFlowGraph } from "../test/story-data";
import { FlowGraphSkeleton, LazyFlowGraph } from "./lazy-flow-graph";

const meta = preview.meta({
  args: { flow: RunFlow.TASK, onSelect: fn(), selected: undefined, steps: FLOWS.task },
  beforeEach: loadFlowGraph,
  component: LazyFlowGraph,
  parameters: { layout: "padded" }
});

export const Loading = meta.story({
  render: (args) => (
    <div data-testid="skeleton">
      <FlowGraphSkeleton steps={args.steps} />
    </div>
  )
});

/** Both at once, to compare them. */
export const Loaded = meta.story({
  render: (args) => (
    <div className="flex flex-col gap-6">
      <div data-testid="graph">
        <LazyFlowGraph {...args} />
      </div>
      <div data-testid="skeleton">
        <FlowGraphSkeleton steps={args.steps} />
      </div>
    </div>
  )
});

Loaded.test("Takes the height its skeleton has kept", async ({ canvas }) => {
  await canvas.findByRole("button", { name: /^Review/ });
  await expect(canvas.getByTestId("graph").offsetHeight).toBe(canvas.getByTestId("skeleton").offsetHeight);
});
