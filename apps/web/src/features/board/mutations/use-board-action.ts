import { toast } from "@szum-tech/design-system";
import { useMutation } from "@tanstack/react-query";
import { tasksQueryOptions } from "~/features/tasks";
import { queryClient, unwrap } from "~/lib/query-client";
import { connectBoard, syncBoard } from "../api/board";
import { boardQueryOptions } from "../api/query-options";

export function useBoardAction() {
  return useMutation({
    mutationFn: (action: "connect" | "sync") => unwrap(action === "connect" ? connectBoard() : syncBoard()),
    onError: (error) => toast.error(error.message),
    /** A sync moves tasks too, also when it fails half way. */
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: boardQueryOptions().queryKey }),
        queryClient.invalidateQueries({ queryKey: tasksQueryOptions().queryKey })
      ])
  });
}
