import { ROLE_PERMISSIONS } from "@szumworks/shared/constants/team";
import {
  type Limits,
  type MemberSettings,
  MemberSettingsSchema,
  type TemplateInput,
  TemplateInputSchema
} from "@szumworks/shared/schemas/team";
import type { Permission } from "@szumworks/shared/types/team";
import { resolveMember } from "@szumworks/shared/utils/member";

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
export function agentValues(agent: TemplateInput, limits: Limits): MemberSettings {
  const { settings } = resolveMember(limits, agent, {});
  const removed = ROLE_PERMISSIONS[settings.role].filter((item) => settings.removedPermissions.includes(item));
  return { ...settings, removedPermissions: removed };
}

function isSame(first: unknown, second: unknown): boolean {
  return JSON.stringify(first) === JSON.stringify(second);
}

/**
 * What the form has to save. An agent follows the defaults in what it leaves out, and saving something else must not
 * change that. A value set back to the default follows it again.
 */
export function agentInput(values: MemberSettings, agent: TemplateInput, limits: Limits): TemplateInput {
  const before = agentValues(agent, limits);
  const { settings: defaults } = resolveMember(limits, null, {});
  const own = MemberSettingsSchema.keyof().options.filter((key) =>
    isSame(values[key], before[key]) ? agent[key] !== undefined : !isSame(values[key], defaults[key])
  );
  const chosen = Object.fromEntries(own.map((key) => [key, values[key]]));
  return TemplateInputSchema.parse({ ...chosen, name: values.name, role: values.role });
}
