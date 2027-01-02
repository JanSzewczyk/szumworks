import type { ProjectDetails } from "@szumworks/shared/schemas/project";
import { spyOn } from "storybook/test";

import { runsQueryOptions } from "~/features/runs";
import { checksQueryOptions } from "~/features/schedule";
import { queryClient } from "~/lib/query-client";
import { projectQueryOptions } from "../api/query-options";
import { gateRun, project } from "./story-data";

/** What the loader of a project's route has fetched. Anything else a story asks for is refused. */
export function loadedProject(details: Partial<ProjectDetails> = {}): void {
  const own = { latestRun: gateRun("passed", ["passed"]), project: project(), ...details };
  queryClient.clear();
  spyOn(window, "fetch").mockImplementation(() =>
    Promise.resolve(Response.json({ message: "The repository cannot be read" }, { status: 422 }))
  );
  queryClient.setQueryData(projectQueryOptions(own.project.id).queryKey, own);
  queryClient.setQueryData(checksQueryOptions().queryKey, []);
  queryClient.setQueryData(runsQueryOptions().queryKey, []);
}
