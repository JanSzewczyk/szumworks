import { toast } from "@szum-tech/design-system";
import type { Service } from "@szumworks/shared/schemas/factory";
import type { Project } from "@szumworks/shared/schemas/project";
import { useMutation } from "@tanstack/react-query";
import { projectsQueryOptions } from "~/features/projects";
import { queryClient, unwrap } from "~/lib/query-client";
import { setService } from "../api/factory";
import { factoryQueryOptions } from "../api/query-options";

export function useSetService(projectId: string, { onSaved }: { onSaved?(project: Project): void } = {}) {
  return useMutation({
    mutationFn: (service: Service) => unwrap(setService(projectId, service)),
    onError: (error) => toast.error(error.message),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: projectsQueryOptions().queryKey }),
        queryClient.invalidateQueries({ queryKey: factoryQueryOptions().queryKey })
      ]),
    onSuccess: (project) => onSaved?.(project)
  });
}
