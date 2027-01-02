import type { AgentCatalog } from "@szumworks/shared/schemas/agent-catalog";
import type { RunSummary } from "@szumworks/shared/schemas/run";
import type { Limits, Member, MemberSettings, Template } from "@szumworks/shared/schemas/team";
import { BaseKind } from "@szumworks/shared/types/team";
import { isBaseMissing } from "@szumworks/shared/utils/agent-catalog";
import { resolveMember } from "@szumworks/shared/utils/member";
import i18next from "i18next";

import { ROLE_ORDER } from "../constants/labels";
import { MemberStatus, memberStatus } from "./member-state";
import { projectNames } from "./project-names";

/** What is worth saying about an agent; most of the time there is nothing. */
export type AgentMark = { kind: "missing" | "off" | "user" | "working" } | { kind: "problem"; text: string };

export type ListedAgent = {
  id: string;
  /** With the defaults for what the agent leaves out. */
  settings: MemberSettings;
  /** Names of the projects that use it. */
  places: Array<string>;
  mark: AgentMark | null;
};

export type AgentFilter = "all" | "claude" | "own";

type Known = {
  catalog: AgentCatalog;
  limits: Limits;
  /** Of every project. */
  members: Array<Member>;
  runs: Array<RunSummary>;
};

/**
 * A project can have its own agents, so its members know best whether the base is there. A member with a base of its
 * own says nothing about the agent's.
 */
export function isAgentBaseMissing(base: MemberSettings["base"], users: Array<Member>, catalog: AgentCatalog): boolean {
  const inheriting = users.filter((member) => member.overrides.base === undefined);
  return inheriting.length > 0 ? inheriting.some((member) => member.baseMissing) : isBaseMissing(base, catalog, null);
}

/** What the user has to act on goes first: an agent can work in one project and wait in another. */
function markOf(base: MemberSettings["base"], users: Array<Member>, { catalog, runs }: Known): AgentMark | null {
  if (isAgentBaseMissing(base, users, catalog)) return { kind: "missing" };
  const statuses = users.map((member) => memberStatus(member, runs));
  if (statuses.includes(MemberStatus.WAITING_USER)) return { kind: "user" };
  return statuses.includes(MemberStatus.WORKING) ? { kind: "working" } : null;
}

/** The link of an agent on the list. */
export function agentLinkId(id: string): string {
  return `agent-${id}`;
}

/** All agents, those with the same role together. */
export function listAgents(templates: Array<Template>, known: Known): Array<ListedAgent> {
  return templates
    .map((template) => {
      const { settings } = resolveMember(known.limits, template.settings, {});
      const users = known.members.filter((member) => member.templateId === template.id);
      return { id: template.id, mark: markOf(settings.base, users, known), places: projectNames(template), settings };
    })
    .toSorted((a, b) => ROLE_ORDER.indexOf(a.settings.role) - ROLE_ORDER.indexOf(b.settings.role));
}

/** What an agent is made from: the name of its base, or its description when it has none. */
export function agentLine({ base, description }: Pick<MemberSettings, "base" | "description">): string {
  if (base.kind !== BaseKind.NONE) return base.ref;
  return description || i18next.t("team:baseKinds.none");
}

function isFromClaude({ kind }: MemberSettings["base"]): boolean {
  return kind === BaseKind.AGENT || kind === BaseKind.SKILL;
}

/** Looks in what the row shows: the name, the role and the base. */
export function matchAgents(agents: Array<ListedAgent>, search: string, filter: AgentFilter): Array<ListedAgent> {
  const needle = search.trim().toLowerCase();
  return agents.filter(({ settings }) => {
    if (filter !== "all" && isFromClaude(settings.base) !== (filter === "claude")) return false;
    const text = [settings.name, i18next.t(`team:roles.${settings.role}`), agentLine(settings)].join("\n");
    return text.toLowerCase().includes(needle);
  });
}
