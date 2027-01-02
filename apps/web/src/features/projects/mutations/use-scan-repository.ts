import { useMutation } from "@tanstack/react-query";
import { unwrap } from "~/lib/query-client";
import { type ScanRequest, scanRepository } from "../api/projects";

/** Reading a repository changes nothing on the server. */
export function useScanRepository() {
  // react-doctor-disable-next-line react-doctor/query-mutation-missing-invalidation -- reads a folder, changes nothing
  return useMutation({
    mutationFn: (request: ScanRequest) => unwrap(scanRepository(request))
  });
}
