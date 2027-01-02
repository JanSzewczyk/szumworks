import type { RunSummary } from "@szumworks/shared/schemas/run";
import { RunStatus } from "@szumworks/shared/types/run";
import i18next from "i18next";

import type { ForemanWork } from "~/features/factory";
import type { GuardOverview } from "~/features/guard";
import { formatWhen } from "~/utils/format-when";
import type { AgentMark } from "./agent-list";

/** What a built-in agent does now, in one line, with the mark of its row. */
export type BuiltInLine = { line: string; mark: AgentMark | null };

type Fact = "checking" | "onHold" | "queued" | "waitingForLimit" | "waitingForUser" | "working";

/** Counts next to each other, without those that are zero. */
function facts(counts: Array<[Fact, number]>): string {
  return counts
    .filter(([, count]) => count > 0)
    .map(([fact, count]) => i18next.t(`team:facts.${fact}`, { count }))
    .join(", ");
}

function countOf(runs: Array<RunSummary>, status: RunStatus): number {
  return runs.filter((run) => run.status === status).length;
}

function foremanMark(isOn: boolean, working: number, waiting: number): AgentMark | null {
  if (!isOn) return { kind: "off" };
  if (working > 0) return { kind: "working" };
  return waiting > 0 ? { kind: "user" } : null;
}

export function foremanLine({ active, held, queued }: ForemanWork, isOn: boolean): BuiltInLine {
  /** A run that waits for an answer or for the limit of Claude keeps its place, but nobody works on it. */
  const waiting = countOf(active, RunStatus.WAITING_ANSWER);
  const working = countOf(active, RunStatus.RUNNING);
  const mark = foremanMark(isOn, working, waiting);
  /** Runs under way finish after the factory is switched off too. */
  if (!isOn && active.length === 0 && queued > 0) return { line: i18next.t("team:facts.off", { count: queued }), mark };
  const line = facts([
    ["working", working],
    ["waitingForUser", waiting],
    ["waitingForLimit", countOf(active, RunStatus.WAITING_LIMIT)],
    ["queued", queued],
    ["onHold", held.length]
  ]);
  return { line: line || i18next.t("team:facts.nothing"), mark };
}

function guardMark({ problems, running }: GuardOverview): AgentMark | null {
  const count = problems.length;
  if (count > 0) return { kind: "problem", text: i18next.t("guard:problemCount", { count }) };
  return running > 0 ? { kind: "working" } : null;
}

function guardText({ idle, nextRunAt, queued, running }: GuardOverview, now: Date): string {
  const line = facts([
    ["checking", running],
    ["queued", queued]
  ]);
  if (line) return line;
  if (idle) return i18next.t(idle === "no-projects" ? "team:facts.noProjects" : "team:facts.noChecks");
  return nextRunAt
    ? i18next.t("team:facts.nextCheck", { time: formatWhen(nextRunAt, now, { short: true }) })
    : i18next.t("team:facts.nothing");
}

export function guardLine(overview: GuardOverview, now: Date): BuiltInLine {
  return { line: guardText(overview, now), mark: guardMark(overview) };
}
