import type { ProjectInput } from "@szumworks/shared/schemas/project";

type Line = ProjectInput["lines"]["features"];

/** The three things a line can do: nothing, or work at one of its levels. */
export type LineMode = "off" | "0" | "1";

export function lineMode({ enabled, level }: Line): LineMode {
  if (!enabled) return "off";
  return level === 0 ? "0" : "1";
}

/** A line switched off keeps its level for when it is switched on again. */
export function withLineMode(line: Line, mode: LineMode): Line {
  return mode === "off" ? { ...line, enabled: false } : { enabled: true, level: Number(mode) };
}
