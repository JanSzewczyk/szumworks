import type { Result } from "@szumworks/shared";
import { focusManager, QueryClient, queryOptions } from "@tanstack/react-query";

import { getBoard, getTaskCard } from "./board.ts";
import { listChecks } from "./checks.ts";
import { getClaudeUsage } from "./claude-usage.ts";
import { getIdentity } from "./identity.ts";
import { getLanguageSetting } from "./language.ts";
import { getProject, listProfiles, listProjects } from "./projects.ts";
import { getSystemStatus } from "./system.ts";
import { listTasks } from "./tasks.ts";
import { getAgentCatalog, getMemberDefaults, getNameCheck, getTeam, listTemplates } from "./team.ts";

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
  board: () => queryOptions({ queryFn: () => unwrap(getBoard()), queryKey: ["board"] }),
  catalog: () => queryOptions({ queryFn: () => unwrap(getAgentCatalog()), queryKey: ["catalog"] }),
  checks: () => queryOptions({ queryFn: () => unwrap(listChecks()), queryKey: ["checks"] }),
  /** `isExtra`: a failed refresh says nothing about the page, so `StaleNotice` skips it. */
  claudeUsage: () =>
    queryOptions({ meta: { isExtra: true }, queryFn: () => unwrap(getClaudeUsage()), queryKey: ["claude-usage"] }),
  identity: () => queryOptions({ queryFn: () => unwrap(getIdentity()), queryKey: ["identity"] }),
  language: () => queryOptions({ queryFn: () => unwrap(getLanguageSetting()), queryKey: ["language"] }),
  memberDefaults: () => queryOptions({ queryFn: () => unwrap(getMemberDefaults()), queryKey: ["member-defaults"] }),
  nameCheck: () => queryOptions({ queryFn: () => unwrap(getNameCheck()), queryKey: ["name-check"] }),
  profiles: () => queryOptions({ queryFn: () => unwrap(listProfiles()), queryKey: ["profiles"] }),
  project: (id: string) => queryOptions({ queryFn: () => unwrap(getProject(id)), queryKey: ["projects", id] }),
  projects: () => queryOptions({ queryFn: () => unwrap(listProjects()), queryKey: ["projects"] }),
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
  templates: () => queryOptions({ queryFn: () => unwrap(listTemplates()), queryKey: ["templates"] })
};
