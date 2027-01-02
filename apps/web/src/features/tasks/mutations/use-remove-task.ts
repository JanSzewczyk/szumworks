import { toast } from "@szum-tech/design-system";
import { useMutation } from "@tanstack/react-query";
import { queryClient, unwrap } from "~/lib/query-client";
import { tasksQueryOptions } from "../api/query-options";
import { removeTask } from "../api/tasks";

export function useRemoveTask({ onRemoved }: { onRemoved(): void }) {
  return useMutation({
    mutationFn: (id: string) => unwrap(removeTask(id)),
    onError: (error) => toast.error(error.message),
    onSuccess() {
      onRemoved();
      return queryClient.invalidateQueries({ queryKey: tasksQueryOptions().queryKey });
    }
  });
}
