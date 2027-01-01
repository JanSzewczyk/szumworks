import type { Profile } from "@szumworks/shared";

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

export function parseGate(text: string): Profile["gateScripts"] {
  return rows(text);
}

export function formatTeam(team: Profile["team"]): string {
  return team.map((member) => `${member.role} | ${member.name} | ${member.base}`).join("\n");
}

/** Incomplete rows are kept, so that the schema rejects them instead of losing them. */
export function parseTeam(text: string): Array<Record<string, string | undefined>> {
  return rows(text).map(([role, name, base]) => ({ role, name, base }));
}
