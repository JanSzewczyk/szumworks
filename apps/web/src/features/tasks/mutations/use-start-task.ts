import { toast } from "@szum-tech/design-system";
import type { Run } from "@szumworks/shared/schemas/run";
import type { Task, TaskInput } from "@szumworks/shared/schemas/task";
import { useMutation } from "@tanstack/react-query";
import { startRun } from "~/features/runs";
import { queryClient, unwrap } from "~/lib/query-client";
import { tasksQueryOptions } from "../api/query-options";
import { updateTask } from "../api/tasks";

type Options = {
  isDirty: boolean;
  seen: string;
  onSaved(task: Task): void;
  onStarted(run: Run): Promise<void>;
};

/** Runs what is on the screen, so unsaved changes are saved first. */
export function useStartTask({ isDirty, seen, onSaved, onStarted }: Options) {
  return useMutation({
    async mutationFn({ id, next }: { id: string; next: TaskInput }) {
      if (isDirty) onSaved(await unwrap(updateTask(id, next, seen)));
      return unwrap(startRun(id));
    },
    onError: (error) => toast.error(error.message),
    onSettled: () => queryClient.invalidateQueries({ queryKey: tasksQueryOptions().queryKey }),
    onSuccess: onStarted
  });
}
