import type { ScanResult } from "@szumworks/shared/schemas/project";
import { useMutation } from "@tanstack/react-query";
import { unwrap } from "~/lib/query-client";
import { cloneRepository } from "../api/projects";

export function useCloneRepository({ onCloned }: { onCloned(scan: ScanResult): void }) {
  // react-doctor-disable-next-line react-doctor/query-mutation-missing-invalidation -- writes a folder no query reads
  return useMutation({
    mutationFn: ({ url, targetPath }: { url: string; targetPath: string }) => unwrap(cloneRepository(url, targetPath)),
    onSuccess: onCloned
  });
}
