import { Language } from "@szumworks/shared/i18n/language";
import type { MemberBase, TemplateInput } from "@szumworks/shared/schemas/team";
import { BaseKind, BuiltinAgent, MemberModel, MemberRole } from "@szumworks/shared/types/team";
import i18next from "i18next";

const PLUGIN = "sdd";

/** Who prepares features and checks them against what was approved, in the order they are added. */
const CREW = [
  /** The one who talks to the user, so it is described here and not by an agent that works alone. */
  {
    agent: null,
    key: BuiltinAgent.ARCHITECT,
    limits: { maxCostUsd: 3, model: MemberModel.OPUS },
    role: MemberRole.ARCHITECT,
    text: "crew.architect"
  },
  {
    agent: `${PLUGIN}:plan-reviewer`,
    key: BuiltinAgent.PLAN_REVIEWER,
    limits: { maxCostUsd: 2, model: MemberModel.OPUS },
    role: MemberRole.ARCHITECT,
    text: "crew.plan-reviewer"
  },
  ...(
    [
      BuiltinAgent.CODEBASE_SURVEYOR,
      BuiltinAgent.HISTORY_ANALYST,
      BuiltinAgent.DOCS_RESEARCHER,
      BuiltinAgent.RISK_ANALYST
    ] as const
  ).map((key) => ({
    agent: `${PLUGIN}:${key}`,
    key,
    limits: { maxCostUsd: 1, model: MemberModel.SONNET },
    role: MemberRole.RESEARCHER,
    text: `crew.${key}` as const
  })),
  {
    agent: `${PLUGIN}:spec-verifier`,
    key: BuiltinAgent.SPEC_VERIFIER,
    limits: { maxCostUsd: 2, model: MemberModel.SONNET },
    role: MemberRole.REVIEWER,
    text: "crew.spec-verifier"
  }
] as const;

const SPECIALISTS = [
  /** Reading strangers' texts asks for care, so not the smallest model; the work itself is short. */
  {
    agent: null,
    key: BuiltinAgent.TRIAGE,
    limits: { maxCostUsd: 1, maxTurns: 30, model: MemberModel.SONNET, timeoutMinutes: 15 },
    role: MemberRole.SPECIALIST,
    text: "triage"
  },
  /** Judging what is worth doing takes a good model; looking at the app takes more turns than reading reports. */
  {
    agent: null,
    key: BuiltinAgent.HUNTER,
    limits: { maxCostUsd: 2, maxTurns: 60, model: MemberModel.SONNET, timeoutMinutes: 30 },
    role: MemberRole.SPECIALIST,
    text: "hunter"
  }
] as const;

export const BUILTIN_AGENTS = [...CREW, ...SPECIALISTS];

export const CREW_KEYS: ReadonlyArray<BuiltinAgent> = CREW.map(({ key }) => key);

export type BuiltinDefinition = (typeof BUILTIN_AGENTS)[number];

/** A text stays in the language it was saved in, so it is compared with every one. */
function inEveryLanguage({ text }: BuiltinDefinition, part: "description" | "name"): Array<string> {
  return Object.values(Language).map((lng) => i18next.t(`member:${text}.${part}`, { lng }));
}

function hasItsName(definition: BuiltinDefinition, { name, role }: Pick<TemplateInput, "name" | "role">): boolean {
  return role === definition.role && inEveryLanguage(definition, "name").includes(name);
}

/** The plugin's agent, once the plugin is there. */
function pluginBase({ agent }: BuiltinDefinition, agentNames: ReadonlySet<string>): MemberBase | null {
  return agent !== null && agentNames.has(agent) ? { kind: BaseKind.AGENT, ref: agent } : null;
}

/** A new built-in agent. Without the plugin it works from its description. */
export function builtinSettings(definition: BuiltinDefinition, agentNames: ReadonlySet<string>): TemplateInput | null {
  const base = pluginBase(definition, agentNames);
  /** Another reviewer without the verifier's own instructions would only repeat the first one. */
  if (!base && definition.key === BuiltinAgent.SPEC_VERIFIER) return null;
  return {
    ...definition.limits,
    base: base ?? { kind: BaseKind.NONE, ref: "" },
    description: i18next.t(`member:${definition.text}.description`),
    name: i18next.t(`member:${definition.text}.name`),
    role: definition.role
  };
}

/** The base an agent made before the plugin gets from it; `null` when it has one or the user described it anew. */
export function laterBase(
  definition: BuiltinDefinition,
  { base, description = "" }: TemplateInput,
  agentNames: ReadonlySet<string>
): MemberBase | null {
  const isOriginal = inEveryLanguage(definition, "description").includes(description);
  return isOriginal && (base?.kind ?? BaseKind.NONE) === BaseKind.NONE ? pluginBase(definition, agentNames) : null;
}

type Candidate = { builtin: BuiltinAgent | null; id: string; settings: TemplateInput };

/**
 * The template that becomes the built-in agent, out of those made before it had a key, given oldest first. A team made
 * before and after the plugin was installed left two: the one built on an agent wins, then the one in use.
 */
export function pickBuiltin<T extends Candidate>(
  definition: BuiltinDefinition,
  templates: ReadonlyArray<T>,
  usedIds: ReadonlySet<string | null>
): T | undefined {
  function rank({ id, settings }: T): number {
    return (settings.base?.kind === BaseKind.AGENT ? 2 : 0) + (usedIds.has(id) ? 1 : 0);
  }
  const [best] = templates
    .filter(({ builtin, settings }) => builtin === null && hasItsName(definition, settings))
    .toSorted((a, b) => rank(b) - rank(a));
  return best;
}

/** A member with what tells which built-in agent it is. */
export type Present = {
  /** Of its template. */
  builtin: BuiltinAgent | null;
  settings: Pick<TemplateInput, "name" | "role"> & { base: MemberBase };
};

/** The key decides. Without one, a member with its name or base, from any plugin, does the same work. */
export function isBuiltin(key: BuiltinAgent, { builtin, settings }: Present): boolean {
  if (builtin !== null) return builtin === key;
  return BUILTIN_AGENTS.some(
    (definition) =>
      definition.key === key &&
      (hasItsName(definition, settings) ||
        (settings.role === definition.role &&
          definition.agent !== null &&
          settings.base.ref.endsWith(definition.agent.slice(PLUGIN.length))))
  );
}
