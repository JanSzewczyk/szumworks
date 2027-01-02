import { toast } from "@szum-tech/design-system";
import type { Project } from "@szumworks/shared/schemas/project";
import { useMutation } from "@tanstack/react-query";
import { projectsQueryOptions } from "~/features/projects";
import { queryClient, unwrap } from "~/lib/query-client";
import { setService } from "../api/factory";
import { factoryQueryOptions } from "../api/query-options";
import { lineSwitches } from "../schemas/foreman-project-values";

/** The switch of the project only: its lines stay as they are. */
export function useSwitchProject() {
  return useMutation({
    mutationFn: ({ enabled, project }: { enabled: boolean; project: Project }) =>
      unwrap(setService(project.id, { enabled, lines: lineSwitches(project) })),
    onError: (error) => toast.error(error.message),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: projectsQueryOptions().queryKey }),
        queryClient.invalidateQueries({ queryKey: factoryQueryOptions().queryKey })
      ])
  });
}
