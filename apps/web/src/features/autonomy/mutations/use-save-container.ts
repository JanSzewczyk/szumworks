import { toast } from "@szum-tech/design-system";
import type { ContainerSettings } from "@szumworks/shared/schemas/container";
import { useMutation } from "@tanstack/react-query";
import { queryClient, unwrap } from "~/lib/query-client";
import { saveContainer } from "../api/autonomy";
import { containerQueryOptions } from "../api/query-options";

export function useSaveContainer({ onSaved }: { onSaved(): void }) {
  return useMutation({
    mutationFn: (settings: ContainerSettings) => unwrap(saveContainer(settings)),
    onError: (error) => toast.error(error.message),
    onSuccess(saved) {
      onSaved();
      queryClient.setQueryData(containerQueryOptions().queryKey, saved);
    }
  });
}
