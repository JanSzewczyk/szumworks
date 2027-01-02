import type { Project } from "@szumworks/shared/schemas/project";
import * as React from "react";

import { useScanRepository } from "../mutations/use-scan-repository";
import { useLastSignal } from "./use-last-signal";

/** A new scan of a project, and what its dialog needs while it is open. */
export function useRescan(project: Project) {
  const [open, setOpen] = React.useState(false);
  /** What opened the dialog, where focus goes back to. */
  const returnFocusRef = React.useRef<HTMLElement | null>(null);
  const scan = useScanRepository();
  const { start, stop } = useLastSignal();

  return {
    dialog: {
      error: scan.error?.message ?? null,
      onClose(): void {
        setOpen(false);
        /** A scan still under way is stopped, and its failure is no news. */
        stop();
        scan.reset();
      },
      returnFocusRef,
      scan: scan.data
    },
    open,
    rescan(opener: HTMLElement | null): void {
      returnFocusRef.current = opener;
      setOpen(true);
      scan.mutate({ branch: project.mainBranch, path: project.path, projectId: project.id, signal: start() });
    }
  };
}
