import type { ScanResult } from "@szumworks/shared/schemas/project";
import { useMutation } from "@tanstack/react-query";
import { unwrap } from "~/lib/query-client";
import { scanRepository } from "../api/projects";

type Callbacks = {
  onMutate?(): void;
  onError?(error: Error): void;
  onSuccess(scan: ScanResult): void;
};

/** Reading a repository changes nothing on the server. */
export function useScanRepository(callbacks: Callbacks) {
  // react-doctor-disable-next-line react-doctor/query-mutation-missing-invalidation -- reads a folder, changes nothing
  return useMutation({
    mutationFn: ({ path, branch }: { path: string; branch?: string }) => unwrap(scanRepository(path, branch)),
    ...callbacks
  });
}
