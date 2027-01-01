import type { Result } from "@szumworks/shared";
import { focusManager, MutationCache, QueryClient, queryOptions } from "@tanstack/react-query";

import { getBoard, getTaskCard } from "./board.ts";
import { listChecks } from "./checks.ts";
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
  },
  mutationCache: new MutationCache({
    /**
     * One save changes several views (a template changes members, a project its checks), and asking a local
     * server again is cheap. Awaited, so the page is up to date when the mutation resolves.
     */
    onSuccess: (_data, _variables, _result, mutation) =>
      mutation.meta?.keepCache ? undefined : queryClient.invalidateQueries()
  })
});

declare module "@tanstack/react-query" {
  interface Register {
    /** For a mutation that leaves the page: reloading it would ask for what may no longer exist. */
    mutationMeta: { keepCache?: boolean };
  }
}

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

export function refresh(): Promise<void> {
  return queryClient.invalidateQueries();
}

/** For data that changes while the page is open. `null` pauses it. */
export function live(intervalMs: number | null) {
  return intervalMs === null
    ? { refetchInterval: false as const, refetchOnWindowFocus: false }
    : { refetchInterval: intervalMs, refetchOnWindowFocus: true };
}

export const queries = {
  board: () => queryOptions({ queryFn: ({ signal }) => unwrap(getBoard(signal)), queryKey: ["board"] }),
  catalog: () => queryOptions({ queryFn: ({ signal }) => unwrap(getAgentCatalog(signal)), queryKey: ["catalog"] }),
  checks: () => queryOptions({ queryFn: ({ signal }) => unwrap(listChecks(signal)), queryKey: ["checks"] }),
  memberDefaults: () =>
    queryOptions({ queryFn: ({ signal }) => unwrap(getMemberDefaults(signal)), queryKey: ["member-defaults"] }),
  nameCheck: () => queryOptions({ queryFn: ({ signal }) => unwrap(getNameCheck(signal)), queryKey: ["name-check"] }),
  profiles: () => queryOptions({ queryFn: ({ signal }) => unwrap(listProfiles(signal)), queryKey: ["profiles"] }),
  project: (id: string) =>
    queryOptions({ queryFn: ({ signal }) => unwrap(getProject(id, signal)), queryKey: ["projects", id] }),
  projects: () => queryOptions({ queryFn: ({ signal }) => unwrap(listProjects(signal)), queryKey: ["projects"] }),
  systemStatus: () =>
    queryOptions({ queryFn: ({ signal }) => unwrap(getSystemStatus(signal)), queryKey: ["system-status"] }),
  /** Not kept after the panel closes: the publish dialog has to show the card as it is. */
  taskCard: (taskId: string) =>
    queryOptions({
      gcTime: 0,
      queryFn: ({ signal }) => unwrap(getTaskCard(taskId, signal)),
      queryKey: ["task-card", taskId]
    }),
  tasks: () => queryOptions({ queryFn: ({ signal }) => unwrap(listTasks(signal)), queryKey: ["tasks"] }),
  team: (projectId: string) =>
    queryOptions({ queryFn: ({ signal }) => unwrap(getTeam(projectId, signal)), queryKey: ["team", projectId] }),
  templates: () => queryOptions({ queryFn: ({ signal }) => unwrap(listTemplates(signal)), queryKey: ["templates"] })
};
