import { DEFAULT_LIMITS } from "@szumworks/shared/constants/team";
import { expect } from "storybook/test";
import preview from "#.storybook/preview";
import { withRouter } from "#.storybook/with-router";

import { catalog, template } from "../test/story-data";
import { type ListedAgent, listAgents } from "../utils/agent-list";
import { AgentList } from "./agent-list";

const AGENTS: Array<ListedAgent> = listAgents(
  [
    template("Web developer", "developer", { base: { kind: "agent", ref: "web:developer" } }, ["store", "blog", "api"]),
    template("Web reviewer", "reviewer", { base: { kind: "agent", ref: "web:reviewer" }, model: "opus" }, ["store"]),
    template("App tester", "qa", { base: { kind: "agent", ref: "qa:gone" } }),
    template("Architect", "architect", { description: "Writes the specification with you, then the plan" }, ["store"]),
    template("Hunter", "specialist", { description: "Proposes at most three improvements at a time" })
  ],
  { catalog: catalog("web:developer", "web:reviewer"), limits: DEFAULT_LIMITS, members: [], runs: [] }
).map((agent) => {
  if (agent.id === "Web developer") return { ...agent, mark: { kind: "working" } };
  return agent.id === "Architect" ? { ...agent, mark: { kind: "user" } } : agent;
});

const meta = preview.meta({
  args: { agents: AGENTS },
  component: AgentList,
  decorators: [withRouter]
});

export const Agents = meta.story({});

Agents.test("Shows what an agent is, where it works and how it is", async ({ canvas }) => {
  await expect(canvas.getByRole("row", { name: /^Web developer/ })).toHaveTextContent(
    /web:developer.*Developer.*sonnet.*store and 2 others.*Working/
  );
  await expect(canvas.getByRole("row", { name: /^Web reviewer/ })).toHaveTextContent(/opus.*store$/);
  await expect(canvas.getByRole("row", { name: /^App tester/ })).toHaveTextContent(/None.*Base missing/);
  await expect(canvas.getByRole("row", { name: /^Architect/ })).toHaveTextContent(/Waiting for you/);
});

Agents.test("A row opens its agent", async ({ canvas }) => {
  await expect(canvas.getByRole("link", { name: "Architect" })).toHaveAttribute("href", "/team/templates/Architect");
});

Agents.test("Keeps one filter on", async ({ canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("radio", { name: "Own" }));
  await userEvent.click(canvas.getByRole("radio", { name: "Own" }));

  await expect(canvas.getByRole("radio", { name: "Own" })).toBeChecked();
  await expect(canvas.getAllByRole("link").map((link) => link.textContent)).toEqual(["Architect", "Hunter"]);
});

Agents.test("Says that nobody matches and clears both filters", async ({ canvas, userEvent }) => {
  const search = canvas.getByRole("textbox", { name: "Search agents" });
  await userEvent.type(search, "reviewer");
  await expect(canvas.getAllByRole("link")).toHaveLength(1);

  await userEvent.click(canvas.getByRole("radio", { name: "Own" }));
  await expect(canvas.getByText("Nobody matches")).toBeVisible();

  await userEvent.click(canvas.getByRole("button", { name: "Clear filters" }));
  await expect(canvas.getAllByRole("link")).toHaveLength(AGENTS.length);
  await expect(search).toHaveValue("");
  await expect(search).toHaveFocus();
});
