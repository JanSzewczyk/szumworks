import { expect } from "storybook/test";
import preview from "#.storybook/preview";
import { withRouter } from "#.storybook/with-router";

import { AgentUses } from "./agent-uses";

const meta = preview.meta({
  args: {
    uses: [
      {
        differences: [],
        mark: null,
        memberId: "a",
        project: { id: "store", name: "store" },
        scope: "Whole project"
      },
      {
        differences: ["Model: opus", "Turn limit: 30"],
        mark: { kind: "working" },
        memberId: "b",
        project: { id: "blog", name: "blog" },
        scope: "studio, api-client"
      }
    ]
  },
  component: AgentUses,
  decorators: [withRouter]
});

export const Uses = meta.story({});

Uses.test("Says what differs in a project and leads to its team", async ({ canvas }) => {
  await expect(canvas.getByRole("row", { name: /^store/ })).toHaveTextContent(/No changes$/);
  await expect(canvas.getByRole("row", { name: /^blog/ })).toHaveTextContent(
    /studio, api-client.*Model: opus, Turn limit: 30.*Working$/
  );
  await expect(canvas.getByRole("link", { name: "blog" })).toHaveAttribute("href", "/projects/blog/team");
});
