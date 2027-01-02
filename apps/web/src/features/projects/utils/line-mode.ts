import type { ProjectInput } from "@szumworks/shared/schemas/project";

type Line = ProjectInput["lines"]["features"];

/** The three things a line can do: nothing, or work at one of its levels. */
export type LineMode = "off" | "0" | "1";

export function lineMode({ enabled, level }: Line): LineMode {
  if (!enabled) return "off";
  return lineLevel({ enabled, level });
}

/** What a line does when it is on. */
export type LineLevel = Exclude<LineMode, "off">;

export function lineLevel({ level }: Line): LineLevel {
  return level === 0 ? "0" : "1";
}

/** The levels of `edited` over the lines as they are: the switches are changed elsewhere, maybe meanwhile. */
export function withLevels(lines: ProjectInput["lines"], edited: ProjectInput["lines"]): ProjectInput["lines"] {
  return {
    discovery: { ...lines.discovery, level: edited.discovery.level },
    features: { ...lines.features, level: edited.features.level },
    maintenance: { ...lines.maintenance, level: edited.maintenance.level }
  };
}

/** A line switched off keeps its level for when it is switched on again. */
export function withLineMode(line: Line, mode: LineMode): Line {
  return mode === "off" ? { ...line, enabled: false } : { enabled: true, level: Number(mode) };
}
