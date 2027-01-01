import type { Result } from "@szumworks/shared/lib/service-error";
import type { Run } from "@szumworks/shared/schemas/run";
import type { StatisticsFilter } from "@szumworks/shared/schemas/statistics";
import { focusManager, QueryClient, queryOptions } from "@tanstack/react-query";

import { getAutonomy, getContainer, listDiscovery, listImprovements } from "~/features/autonomy/api/autonomy";
import { getBoard, getTaskCard } from "~/features/board/api/board";
import { getClaudeUsage } from "~/features/claude-usage/api/claude-usage";
import { getCaseDraft, getEvaluation, getEvaluations, TRIAL_RUNS } from "~/features/evaluations/api/evaluations";
import { getFactory, listRoutines } from "~/features/factory/api/factory";
import { listFlows } from "~/features/flows/api/flows";
import { getProject, listProfiles, listProjects } from "~/features/projects/api/projects";
import { getRun, getRunDiff, listRuns } from "~/features/runs/api/runs";
import { listChecks } from "~/features/schedule/api/checks";
import { getIdentity } from "~/features/settings/api/identity";
import { getSystemStatus } from "~/features/settings/api/system";
import { getMemberStatistics, getStatistics } from "~/features/statistics/api/statistics";
import { listTasks } from "~/features/tasks/api/tasks";
import { getAgentCatalog, getMemberDefaults, getNameCheck, getTeam, listTemplates } from "~/features/team/api/team";
import { getLanguageSetting } from "~/lib/language-api";

/** Queries and mutations report a refusal by throwing; the API functions return it. */
export async function unwrap<T>(result: Promise<Result<T>>): Promise<T> {
  const [error, data] = await result;
  if (error) throw error;
  return data;
}

export const queryClient: QueryClient = new QueryClient({
  defaultOptions: {
    mutations: { networkMode: "always" },
    queries: {
      /** The server is on this machine, so being offline says nothing about reaching it. */
      networkMode: "always",
      /** The route's loader has just fetched. */
      refetchOnMount: false,
      refetchOnWindowFocus: false,
      retry: false
    }
  }
});

/** The default listens to tab visibility only; a window that gets focus back should refresh too. */
focusManager.setEventListener((onFocusChange) => {
  function notify(): void {
    onFocusChange();
  }
  window.addEventListener("focus", notify);
  window.addEventListener("visibilitychange", notify);
  return () => {
    window.removeEventListener("focus", notify);
    window.removeEventListener("visibilitychange", notify);
  };
});

/** For data that changes while the page is open. `null` pauses it. */
export function live(intervalMs: number | null) {
  return intervalMs === null
    ? { refetchInterval: false as const, refetchOnWindowFocus: false }
    : { refetchInterval: intervalMs, refetchOnWindowFocus: true };
}

/**
 * None of these takes Query's abort signal: a fetch that a page is leaving would then be cancelled and put the
 * old data back, also while the next page's loader is waiting for it.
 */
export const queries = {
  /** The settings below load with their own section: GitHub and Docker may take a while to answer. */
  autonomy: () =>
    queryOptions({ meta: { isExtra: true }, queryFn: () => unwrap(getAutonomy()), queryKey: ["autonomy"] }),
  board: () => queryOptions({ queryFn: () => unwrap(getBoard()), queryKey: ["board"] }),
  caseDraft: (runId: string) =>
    queryOptions({
      meta: { isExtra: true },
      queryFn: () => unwrap(getCaseDraft(runId)),
      queryKey: ["case-draft", runId]
    }),
  catalog: () => queryOptions({ queryFn: () => unwrap(getAgentCatalog()), queryKey: ["catalog"] }),
  checks: () => queryOptions({ queryFn: () => unwrap(listChecks()), queryKey: ["checks"] }),
  /** `isExtra`: a failed refresh says nothing about the page, so `StaleNotice` skips it. */
  claudeUsage: () =>
    queryOptions({ meta: { isExtra: true }, queryFn: () => unwrap(getClaudeUsage()), queryKey: ["claude-usage"] }),
  container: () =>
    queryOptions({ meta: { isExtra: true }, queryFn: () => unwrap(getContainer()), queryKey: ["container"] }),
  discovery: () =>
    queryOptions({ meta: { isExtra: true }, queryFn: () => unwrap(listDiscovery()), queryKey: ["discovery"] }),
  evaluation: (id: string) => queryOptions({ queryFn: () => unwrap(getEvaluation(id)), queryKey: ["evaluations", id] }),
  evaluations: () => queryOptions({ queryFn: () => unwrap(getEvaluations()), queryKey: ["evaluations"] }),
  factory: () => queryOptions({ queryFn: () => unwrap(getFactory()), queryKey: ["factory"] }),
  flows: () => queryOptions({ queryFn: () => unwrap(listFlows()), queryKey: ["flows"] }),
  identity: () => queryOptions({ queryFn: () => unwrap(getIdentity()), queryKey: ["identity"] }),
  improvements: () => queryOptions({ queryFn: () => unwrap(listImprovements()), queryKey: ["improvements"] }),
  language: () => queryOptions({ queryFn: () => unwrap(getLanguageSetting()), queryKey: ["language"] }),
  memberDefaults: () => queryOptions({ queryFn: () => unwrap(getMemberDefaults()), queryKey: ["member-defaults"] }),
  memberStatistics: (id: string) =>
    queryOptions({
      meta: { isExtra: true },
      queryFn: () => unwrap(getMemberStatistics(id)),
      queryKey: ["member-statistics", id]
    }),
  nameCheck: () => queryOptions({ queryFn: () => unwrap(getNameCheck()), queryKey: ["name-check"] }),
  profiles: () => queryOptions({ queryFn: () => unwrap(listProfiles()), queryKey: ["profiles"] }),
  project: (id: string) => queryOptions({ queryFn: () => unwrap(getProject(id)), queryKey: ["projects", id] }),
  projects: () => queryOptions({ queryFn: () => unwrap(listProjects()), queryKey: ["projects"] }),
  routines: () => queryOptions({ queryFn: () => unwrap(listRoutines()), queryKey: ["routines"] }),
  run: (id: string) => queryOptions({ queryFn: () => unwrap(getRun(id)), queryKey: ["runs", id] }),
  /** Keyed by the commit: every step that saves its work makes a new diff. */
  runDiff: ({ id, headCommit }: Run) =>
    queryOptions({
      meta: { isExtra: true },
      queryFn: () => unwrap(getRunDiff(id)),
      queryKey: ["run-diff", id, headCommit]
    }),
  runs: () => queryOptions({ queryFn: () => unwrap(listRuns()), queryKey: ["runs"] }),
  statistics: (filter: StatisticsFilter) =>
    queryOptions({ queryFn: () => unwrap(getStatistics(filter)), queryKey: ["statistics", filter] }),
  systemStatus: () => queryOptions({ queryFn: () => unwrap(getSystemStatus()), queryKey: ["system-status"] }),
  /** Not kept after the panel closes: the publish dialog has to show the card as it is. */
  taskCard: (taskId: string) =>
    queryOptions({
      gcTime: 0,
      queryFn: () => unwrap(getTaskCard(taskId)),
      queryKey: ["task-card", taskId]
    }),
  tasks: () => queryOptions({ queryFn: () => unwrap(listTasks()), queryKey: ["tasks"] }),
  team: (projectId: string) =>
    queryOptions({ queryFn: () => unwrap(getTeam(projectId)), queryKey: ["team", projectId] }),
  templates: () => queryOptions({ queryFn: () => unwrap(listTemplates()), queryKey: ["templates"] }),
  trialDiff: ({ id, headCommit }: Run) =>
    queryOptions({
      meta: { isExtra: true },
      queryFn: () => unwrap(getRunDiff(id, TRIAL_RUNS)),
      queryKey: ["run-diff", id, headCommit]
    }),
  trialRun: (id: string) =>
    queryOptions({ queryFn: () => unwrap(getRun(id, TRIAL_RUNS)), queryKey: ["trial-runs", id] })
};
