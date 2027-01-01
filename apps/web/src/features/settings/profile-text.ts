import { type Profile, ProfileSchema } from "@szumworks/shared/schemas/profile";
import i18next from "i18next";
import type { Resolver } from "react-hook-form";

import { fieldErrors } from "~/components/form-errors";

function rows(text: string): Array<Array<string>> {
  return text
    .split("\n")
    .map((line) =>
      line
        .split("|")
        .map((part) => part.trim())
        .filter(Boolean)
    )
    .filter((parts) => parts.length > 0);
}

export function formatGate(gateScripts: Profile["gateScripts"]): string {
  return gateScripts.map((alternatives) => alternatives.join(" | ")).join("\n");
}

function parseGate(text: string): Profile["gateScripts"] {
  return rows(text);
}

export function formatTeam(team: Profile["team"]): string {
  return team.map((member) => `${member.role} | ${member.name} | ${member.base}`).join("\n");
}

/** Incomplete rows are kept, so that the schema rejects them instead of losing them. */
function parseTeam(text: string): Array<Record<string, string | undefined>> {
  return rows(text).map(([role, name, base]) => ({ base, name, role }));
}

export type ProfileValues = { gate: string; team: string };

/** Only the team can be wrong: blank gate lines are dropped. */
export function profileResolver(profile: Profile): Resolver<ProfileValues, unknown, Profile> {
  return ({ gate, team }) => {
    const parsed = ProfileSchema.safeParse({ ...profile, gateScripts: parseGate(gate), team: parseTeam(team) });
    return parsed.success
      ? { errors: {}, values: parsed.data }
      : {
          errors: fieldErrors<ProfileValues>([{ field: "team", message: i18next.t("settings:profiles.invalidTeam") }]),
          values: {}
        };
  };
}
