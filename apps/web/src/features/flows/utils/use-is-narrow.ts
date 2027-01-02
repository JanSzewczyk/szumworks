import * as React from "react";

/** Below it a table of steps does not fit next to the menu, and most graphs have to be scrolled sideways. */
const NARROW = "(width < 64rem)";

function subscribe(onChange: () => void): () => void {
  const query = window.matchMedia(NARROW);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

/** Known from the first render, unlike `useIsMobile`: a narrow window must not start loading the graph. */
export function useIsNarrow(): boolean {
  return React.useSyncExternalStore(subscribe, () => window.matchMedia(NARROW).matches);
}
