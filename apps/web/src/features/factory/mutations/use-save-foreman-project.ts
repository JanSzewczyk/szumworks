import type { Result } from "@szumworks/shared/lib/service-error";
import type { Project } from "@szumworks/shared/schemas/project";
import { useMutation } from "@tanstack/react-query";
import { projectsQueryOptions } from "~/features/projects";
import { teamQueryOptions } from "~/features/team";
import { workQueryOptions } from "~/features/work";
import { queryClient } from "~/lib/query-client";
import { saveEach } from "~/utils/save-each";
import { configureRoutine, setService } from "../api/factory";
import { factoryQueryOptions, routinesQueryOptions } from "../api/query-options";
import { type ForemanSave, lineSwitches } from "../schemas/foreman-project-values";

export function useSaveForemanProject(project: Project) {
  function send(save: ForemanSave): Promise<Result<unknown>> {
    return save.key === "lines"
      ? setService(project.id, { enabled: project.enabled, lines: { ...lineSwitches(project), ...save.lines } })
      : configureRoutine(project.id, save.key, save.settings);
  }

  return useMutation({
    mutationFn: (saves: Array<ForemanSave>) => saveEach(saves, send),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: projectsQueryOptions().queryKey }),
        queryClient.invalidateQueries({ queryKey: factoryQueryOptions().queryKey }),
        queryClient.invalidateQueries({ queryKey: workQueryOptions().queryKey }),
        queryClient.invalidateQueries({ queryKey: routinesQueryOptions().queryKey }),
        /** A refusal may mean that the team is no longer what the dialog shows. */
        queryClient.invalidateQueries({ queryKey: teamQueryOptions(project.id).queryKey })
      ])
  });
}
