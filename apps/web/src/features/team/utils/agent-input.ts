import { ROLE_PERMISSIONS } from "@szumworks/shared/constants/team";
import type { AgentCatalog, CatalogEntry } from "@szumworks/shared/schemas/agent-catalog";
import {
  type Limits,
  type MemberBase,
  type MemberOverrides,
  type MemberSettings,
  MemberSettingsSchema,
  type TemplateInput,
  TemplateInputSchema
} from "@szumworks/shared/schemas/team";
import { BaseKind, type Permission } from "@szumworks/shared/types/team";
import { resolveMember } from "@szumworks/shared/utils/member";

import { MODEL_ORDER } from "../constants/labels";
import type { AgentFormValues } from "../schemas/agent-form";
import { shortName } from "./catalog-groups";

const KEYS = MemberSettingsSchema.keyof().options;

/** In the order of the role, so a permission taken away and given back changes nothing. */
export function withPermission(
  { removedPermissions, role }: Pick<MemberSettings, "removedPermissions" | "role">,
  permission: Permission,
  isGranted: boolean
): Array<Permission> {
  return ROLE_PERMISSIONS[role].filter((item) =>
    item === permission ? !isGranted : removedPermissions.includes(item)
  );
}

/** What the form of an agent starts from: its settings, with the defaults for what it leaves out. */
export function agentValues(agent: TemplateInput, limits: Limits): MemberSettings;
export function agentValues(agent: MemberOverrides, limits: Limits): AgentFormValues;
export function agentValues(agent: MemberOverrides, limits: Limits): AgentFormValues {
  const { settings } = resolveMember(limits, agent, {});
  const removed = ROLE_PERMISSIONS[settings.role].filter((item) => settings.removedPermissions.includes(item));
  return { ...settings, removedPermissions: removed, role: agent.role ?? "" };
}

function entryOf({ kind, ref }: MemberBase, catalog: AgentCatalog): CatalogEntry | undefined {
  return catalog.entries.find((entry) => entry.kind === kind && entry.name === ref);
}

/** A new agent on a base: the catalog gives it a name and, if the base says so, a model. */
export function newAgent(base: MemberBase, catalog: AgentCatalog): MemberOverrides {
  const entry = entryOf(base, catalog);
  const model = MODEL_ORDER.find((item) => item === entry?.model);
  return {
    ...(base.kind === BaseKind.NONE ? {} : { base }),
    ...(entry ? { name: shortName(entry.name) } : {}),
    ...(model ? { model } : {})
  };
}

function isSame(first: unknown, second: unknown): boolean {
  return JSON.stringify(first) === JSON.stringify(second);
}

export function isChanged(values: AgentFormValues, start: AgentFormValues): boolean {
  return KEYS.some((key) => !isSame(values[key], start[key]));
}

/**
 * What the form has to save. An agent follows the defaults in what it leaves out, and saving something else must not
 * change that. A value set back to the default follows it again.
 */
export function agentInput(values: MemberSettings, agent: MemberOverrides, limits: Limits): TemplateInput {
  const before = agentValues(agent, limits);
  const { settings: defaults } = resolveMember(limits, null, {});
  const own = KEYS.filter((key) =>
    isSame(values[key], before[key]) ? agent[key] !== undefined : !isSame(values[key], defaults[key])
  );
  const chosen = Object.fromEntries(own.map((key) => [key, values[key]]));
  return TemplateInputSchema.parse({ ...chosen, name: values.name, role: values.role });
}
