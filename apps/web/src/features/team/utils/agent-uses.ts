import type { Project } from "@szumworks/shared/schemas/project";
import type { RunSummary } from "@szumworks/shared/schemas/run";
import type { Member, MemberSettings } from "@szumworks/shared/schemas/team";
import { BaseKind, type Permission } from "@szumworks/shared/types/team";
import i18next from "i18next";

import { formatUsd } from "~/utils/format";
import type { AgentMark } from "./agent-list";
import { MemberStatus, memberStatus } from "./member-state";
import { scopeLabel } from "./scope-label";

/** An agent in the team of one project. */
export type AgentUse = {
  memberId: string;
  project: Pick<Project, "id" | "name">;
  scope: string;
  /** What the project sets in its own way, one text each. */
  differences: Array<string>;
  mark: AgentMark | null;
};

type Removed = Pick<MemberSettings, "removedPermissions" | "role">;

/** Another role has permissions of its own, so only what is taken from that one is a difference. */
function removesOthers(own: Removed, agent: Removed): boolean {
  const before: Array<Permission> = own.role === agent.role ? agent.removedPermissions : [];
  const after = own.removedPermissions;
  return after.length !== before.length || after.some((permission) => !before.includes(permission));
}

/** Compared by value: a member can be set to what the agent has anyway. */
function differencesOf(own: MemberSettings, agent: MemberSettings): Array<string> {
  const { base, maxCostUsd, maxTurns, model, name, role, timeoutMinutes } = own;
  const isBaseOther = base.kind !== agent.base.kind || base.ref !== agent.base.ref;
  const baseName = base.kind === BaseKind.NONE ? i18next.t("team:baseKinds.none") : base.ref;
  return [
    name === agent.name ? null : i18next.t("team:differences.name", { value: name }),
    role === agent.role ? null : i18next.t("team:differences.role", { value: i18next.t(`team:roles.${role}`) }),
    isBaseOther ? i18next.t("team:differences.base", { value: baseName }) : null,
    own.description === agent.description ? null : i18next.t("team:differences.description"),
    model === agent.model ? null : i18next.t("team:differences.model", { value: model }),
    maxTurns === agent.maxTurns ? null : i18next.t("team:differences.turns", { value: maxTurns }),
    timeoutMinutes === agent.timeoutMinutes ? null : i18next.t("team:differences.time", { value: timeoutMinutes }),
    maxCostUsd === agent.maxCostUsd ? null : i18next.t("team:differences.cost", { value: formatUsd(maxCostUsd) }),
    removesOthers(own, agent) ? i18next.t("team:differences.permissions") : null
  ].filter((text) => text !== null);
}

const MARKS: Partial<Record<MemberStatus, AgentMark>> = {
  [MemberStatus.OFF]: { kind: "off" },
  [MemberStatus.WAITING_USER]: { kind: "user" },
  [MemberStatus.WORKING]: { kind: "working" }
};

type Known = {
  /** Of every project. */
  members: Array<Member>;
  projects: Array<Project>;
  runs: Array<RunSummary>;
};

/** Where an agent works, in the order of the projects. A project can have it twice, for other modules. */
export function usesOf(agentId: string, agent: MemberSettings, { members, projects, runs }: Known): Array<AgentUse> {
  return projects.flatMap(({ id, modules, name }) =>
    members
      .filter((member) => member.projectId === id && member.templateId === agentId)
      .map((member) => ({
        differences: differencesOf(member.settings, agent),
        mark: member.baseMissing ? { kind: "missing" } : (MARKS[memberStatus(member, runs)] ?? null),
        memberId: member.id,
        project: { id, name },
        scope: scopeLabel(member.scope, modules)
      }))
  );
}
