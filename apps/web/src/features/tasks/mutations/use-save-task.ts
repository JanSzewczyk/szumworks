import { toast } from "@szum-tech/design-system";
import type { Task, TaskInput } from "@szumworks/shared/schemas/task";
import { useMutation } from "@tanstack/react-query";
import { queryClient, unwrap } from "~/lib/query-client";
import { tasksQueryOptions } from "../api/query-options";
import { createTask, updateTask } from "../api/tasks";

type Options = {
  /** `null` creates a new one. */
  task: Task | null;
  /** The version the form was filled from. */
  seen: string;
  onSaved(): void;
};

export function useSaveTask({ task, seen, onSaved }: Options) {
  return useMutation({
    mutationFn: (next: TaskInput) => unwrap(task ? updateTask(task.id, next, seen) : createTask(next)),
    onError: (error) => toast.error(error.message),
    onSuccess() {
      onSaved();
      return queryClient.invalidateQueries({ queryKey: tasksQueryOptions().queryKey });
    }
  });
}
