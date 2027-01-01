import { useRouter } from "@tanstack/react-router";
import * as React from "react";

/**
 * Reloads the page's data now and then: checks change it while the page is open. Paused while a form is
 * open, because a reload that fails replaces the page and the unsaved text with it.
 */
export function useRefresh(intervalMs: number, paused = false): void {
  const router = useRouter();

  React.useEffect(() => {
    if (paused) return;
    function refresh(): void {
      void router.invalidate();
    }
    const timer = setInterval(refresh, intervalMs);
    window.addEventListener("focus", refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [router, intervalMs, paused]);
}
