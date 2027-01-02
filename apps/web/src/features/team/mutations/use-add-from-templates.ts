import { toast } from "@szum-tech/design-system";
import { useMutation } from "@tanstack/react-query";
import { queryClient, unwrap } from "~/lib/query-client";
import { teamQueryOptions, templatesQueryOptions } from "../api/query-options";
import { addCrew, addTriage } from "../api/team";

/** Adds members from their templates: the triage specialist, or those who specify and plan features. */
export function useAddFromTemplates(projectId: string) {
  return useMutation({
    mutationFn: (who: "crew" | "triage") => unwrap<unknown>(who === "crew" ? addCrew(projectId) : addTriage(projectId)),
    onError: (error) => toast.error(error.message),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: teamQueryOptions(projectId).queryKey }),
        queryClient.invalidateQueries({ queryKey: templatesQueryOptions().queryKey })
      ])
  });
}
