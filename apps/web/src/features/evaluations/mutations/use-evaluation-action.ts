import { toast } from "@szum-tech/design-system";
import type { ChoiceInput } from "@szumworks/shared/schemas/evaluation";
import type { CaseSet } from "@szumworks/shared/types/evaluation";
import { useMutation } from "@tanstack/react-query";
import { queryClient, unwrap } from "~/lib/query-client";
import {
  chooseVariant,
  removeCase,
  removeEvaluation,
  resumeEvaluation,
  setCaseSet,
  setVerdict,
  stopEvaluation,
  undoChoice
} from "../api/evaluations";
import { evaluationsQueryOptions } from "../api/query-options";

export type EvaluationAction =
  | { type: "choose"; id: string; input: ChoiceInput }
  | { type: "remove"; id: string }
  | { type: "removeCase"; id: string }
  | { type: "resume"; id: string; budgetUsd: number }
  | { type: "setCaseSet"; id: string; set: CaseSet }
  | { type: "stop"; id: string }
  | { type: "undo"; id: string }
  | { type: "verdict"; trialId: string; isAccepted: boolean | null };

function send(action: EvaluationAction) {
  switch (action.type) {
    case "choose":
      return chooseVariant(action.id, action.input);
    case "remove":
      return removeEvaluation(action.id);
    case "removeCase":
      return removeCase(action.id);
    case "resume":
      return resumeEvaluation(action.id, action.budgetUsd);
    case "setCaseSet":
      return setCaseSet(action.id, action.set);
    case "stop":
      return stopEvaluation(action.id);
    case "undo":
      return undoChoice(action.id);
    default:
      return setVerdict(action.trialId, action.isAccepted);
  }
}

type Options = {
  onRemoved?(): void;
};

/** Runs one of the user's actions on evaluations and cases and shows what the server refused. */
export function useEvaluationAction({ onRemoved }: Options = {}) {
  return useMutation({
    mutationFn: (action: EvaluationAction) => unwrap(send(action)),
    onError: (error) => toast.error(error.message),
    /** A switch of variants changes the team too. */
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: evaluationsQueryOptions().queryKey }),
        queryClient.invalidateQueries({ queryKey: ["team"] })
      ]),
    onSuccess(_, action) {
      if (action.type === "remove") onRemoved?.();
    }
  });
}
