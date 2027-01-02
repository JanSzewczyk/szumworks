import type * as React from "react";

import { formatDuration, formatMinutes } from "~/utils/format";
import { useNow } from "~/utils/use-now";

type ElapsedProps = {
  /** ISO time the work started. */
  since: string;
  /** Whole minutes, for work that takes long. */
  rough?: boolean;
  /** The sentence around the time. */
  children(duration: string): React.ReactNode;
};

/** How long something has been running, counted while it is on screen; only this part renders again. */
export function Elapsed({ since, rough = false, children }: ElapsedProps) {
  const now = useNow(!rough);
  const elapsed = now.getTime() - Date.parse(since);
  return children(rough ? formatMinutes(elapsed) : formatDuration(Math.max(1000, elapsed)));
}
