import type { Project } from "@szumworks/shared/schemas/project";
import { useMutation } from "@tanstack/react-query";
import { projectsQueryOptions } from "~/features/projects";
import { teamQueryOptions } from "~/features/team";
import { queryClient } from "~/lib/query-client";
import { configureRoutine, setService } from "../api/factory";
import { factoryQueryOptions, routinesQueryOptions } from "../api/query-options";
import { type ForemanSave, lineSwitches } from "../schemas/foreman-project-values";

export type ForemanSaveResult = {
  save: ForemanSave;
  /** Why it was not saved, or nothing. */
  error: string | null;
};

/** Sends the changes one after another. One that is refused does not stop the others; the form shows it at its row. */
export function useSaveForemanProject(project: Project) {
  async function send(save: ForemanSave): Promise<ForemanSaveResult> {
    const [error] =
      save.key === "lines"
        ? await setService(project.id, {
            enabled: project.enabled,
            lines: { ...lineSwitches(project), ...save.lines }
          })
        : await configureRoutine(project.id, save.key, save.settings);
    return { error: error?.message ?? null, save };
  }

  return useMutation({
    async mutationFn(saves: Array<ForemanSave>) {
      const results: Array<ForemanSaveResult> = [];
      for (const save of saves) results.push(await send(save));
      return results;
    },
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: projectsQueryOptions().queryKey }),
        queryClient.invalidateQueries({ queryKey: factoryQueryOptions().queryKey }),
        queryClient.invalidateQueries({ queryKey: routinesQueryOptions().queryKey }),
        /** A refusal may mean that the team is no longer what the dialog shows. */
        queryClient.invalidateQueries({ queryKey: teamQueryOptions(project.id).queryKey })
      ])
  });
}
