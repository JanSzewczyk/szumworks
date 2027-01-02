import { toast } from "@szum-tech/design-system";
import type { TaskCard } from "@szumworks/shared/schemas/board";
import { useMutation } from "@tanstack/react-query";
import { tasksQueryOptions } from "~/features/tasks";
import { queryClient, unwrap } from "~/lib/query-client";
import { publishTask } from "../api/board";
import { boardQueryOptions, taskCardQueryOptions } from "../api/query-options";

export function usePublishTask(taskId: string, { onPublished }: { onPublished(): void }) {
  return useMutation({
    mutationFn: ({ title, body }: NonNullable<TaskCard["publish"]>) => unwrap(publishTask(taskId, { body, title })),
    /** The text may have changed: the dialog has to show the current one. */
    onError(error) {
      toast.error(error.message);
      return queryClient.invalidateQueries({ queryKey: taskCardQueryOptions(taskId).queryKey });
    },
    onSuccess(next) {
      onPublished();
      queryClient.setQueryData(taskCardQueryOptions(taskId).queryKey, next);
      return Promise.all([
        queryClient.invalidateQueries({ queryKey: boardQueryOptions().queryKey }),
        queryClient.invalidateQueries({ queryKey: tasksQueryOptions().queryKey })
      ]);
    }
  });
}
