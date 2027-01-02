import { useMutation } from "@tanstack/react-query";
import { queryClient, unwrap } from "~/lib/query-client";
import { configureDiscovery } from "../api/autonomy";
import { discoveryQueryOptions } from "../api/query-options";

export function useConfigureDiscovery({ onSaved }: { onSaved(): void }) {
  return useMutation({
    mutationFn: ({ notesFolder, projectId }: { notesFolder: string; projectId: string }) =>
      unwrap(configureDiscovery(projectId, { notesFolder })),
    onSuccess() {
      onSaved();
      return queryClient.invalidateQueries({ queryKey: discoveryQueryOptions().queryKey });
    }
  });
}
