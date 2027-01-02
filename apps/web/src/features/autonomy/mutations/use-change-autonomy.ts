import { toast } from "@szum-tech/design-system";
import type { ProjectAutonomyInput } from "@szumworks/shared/schemas/autonomy";
import { useMutation } from "@tanstack/react-query";
import { queryClient, unwrap } from "~/lib/query-client";
import { configureAutonomy, switchAutonomy } from "../api/autonomy";
import { autonomyQueryOptions } from "../api/query-options";

export type AutonomyChange =
  { type: "configure"; projectId: string; input: ProjectAutonomyInput } | { type: "switch"; isAllowed: boolean };

export function useChangeAutonomy() {
  return useMutation({
    mutationFn: (change: AutonomyChange) =>
      unwrap(
        change.type === "switch" ? switchAutonomy(change.isAllowed) : configureAutonomy(change.projectId, change.input)
      ),
    onError: (error) => toast.error(error.message),
    onSettled: () => queryClient.invalidateQueries({ queryKey: autonomyQueryOptions().queryKey })
  });
}
