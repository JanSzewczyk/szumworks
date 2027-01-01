import { isDeepStrictEqual } from "node:util";
import {
  type Member,
  type MemberInput,
  type MemberOverrides,
  type MemberSettings,
  MemberSettingsSchema,
  type Scope
} from "@szumworks/shared/schemas/team";

export type Snapshot = { settings: MemberSettings; scope: Scope };

/** A member as it can be saved again. */
export function memberInput({ enabled, isDefault, overrides, scope, templateId }: Member): MemberInput {
  return { enabled, isDefault, overrides, scope, templateId };
}

/**
 * The input that makes a member work with other settings. Only what differs becomes its own; the rest goes on being
 * inherited, so a later change of the template still reaches it.
 */
export function inputWith(member: Member, { scope, settings }: Snapshot): MemberInput {
  const keys = MemberSettingsSchema.keyof().options;
  const changed = keys.filter((key) => !isDeepStrictEqual(member.settings[key], settings[key]));
  const overrides: MemberOverrides = {
    ...member.overrides,
    ...Object.fromEntries(changed.map((key) => [key, settings[key]]))
  };
  return { ...memberInput(member), overrides, scope };
}
