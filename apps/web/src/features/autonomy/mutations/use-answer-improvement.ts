import { toast } from "@szum-tech/design-system";
import { useMutation } from "@tanstack/react-query";
import { tasksQueryOptions } from "~/features/tasks";
import { queryClient, unwrap } from "~/lib/query-client";
import { answerImprovement } from "../api/autonomy";
import { improvementsQueryOptions } from "../api/query-options";

export function useAnswerImprovement(id: string, { onAnswered }: { onAnswered(isAccepted: boolean): void }) {
  return useMutation({
    mutationFn: (isAccepted: boolean) => unwrap(answerImprovement(id, isAccepted)),
    onError: (error) => toast.error(error.message),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: tasksQueryOptions().queryKey }),
        queryClient.invalidateQueries({ queryKey: improvementsQueryOptions().queryKey })
      ]),
    onSuccess: (_, isAccepted) => onAnswered(isAccepted)
  });
}
