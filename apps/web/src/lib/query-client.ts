import type { Result } from "@szumworks/shared/lib/service-error";
import { focusManager, QueryClient } from "@tanstack/react-query";

/** How often a page asks again for what changes while it is open. */
export const REFRESH_MS = 30_000;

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

export type Refresh = ReturnType<typeof live>;
