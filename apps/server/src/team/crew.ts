import type { Member, TemplateInput } from "@szumworks/shared/schemas/team";
import { BaseKind, MemberModel, MemberRole } from "@szumworks/shared/types/team";
import i18next from "i18next";

const PLUGIN = "sdd";

/** Who prepares features and checks them against what was approved, in the order they are added. */
const CREW = [
  /** The one who talks to the user, so it is described here and not by an agent that works alone. */
  { agent: null, maxCostUsd: 3, model: MemberModel.OPUS, name: "architect", role: MemberRole.ARCHITECT },
  {
    agent: "plan-reviewer",
    maxCostUsd: 2,
    model: MemberModel.OPUS,
    name: "plan-reviewer",
    role: MemberRole.ARCHITECT
  },
  ...(["codebase-surveyor", "history-analyst", "docs-researcher", "risk-analyst"] as const).map((name) => ({
    agent: name,
    maxCostUsd: 1,
    model: MemberModel.SONNET,
    name,
    role: MemberRole.RESEARCHER
  })),
  {
    agent: "spec-verifier",
    maxCostUsd: 2,
    model: MemberModel.SONNET,
    name: "spec-verifier",
    role: MemberRole.REVIEWER
  }
] as const;

/** The members of the crew a team does not have yet. Without the plugin they work from their description. */
export function missingCrew(
  members: ReadonlyArray<Pick<Member, "settings">>,
  agentNames: ReadonlySet<string>
): Array<TemplateInput> {
  const missing = CREW.filter(({ agent, name, role }) => {
    const names = ["pl", "en"].map((lng) => i18next.t(`member:crew.${name}.name`, { lng }));
    return !members.some(({ settings }) => {
      if (settings.role !== role) return false;
      return names.includes(settings.name) || (agent !== null && settings.base.ref.endsWith(`:${agent}`));
    });
  });
  return missing.flatMap(({ agent, maxCostUsd, model, name, role }): Array<TemplateInput> => {
    const ref = agent === null ? "" : `${PLUGIN}:${agent}`;
    const isKnown = agentNames.has(ref);
    /** Another reviewer without the verifier's own instructions would only repeat the first one. */
    if (!isKnown && role === MemberRole.REVIEWER) return [];
    return [
      {
        base: isKnown ? { kind: BaseKind.AGENT, ref } : { kind: BaseKind.NONE, ref: "" },
        description: i18next.t(`member:crew.${name}.description`),
        maxCostUsd,
        model,
        name: i18next.t(`member:crew.${name}.name`),
        role
      }
    ];
  });
}
