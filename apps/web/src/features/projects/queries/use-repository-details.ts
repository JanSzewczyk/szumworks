import type { Project } from "@szumworks/shared/schemas/project";
import { useQuery } from "@tanstack/react-query";

import { repositoryDetailsQueryOptions } from "../api/query-options";

/** Loads on its own and never holds the page. */
export function useRepositoryDetails({ id, remoteUrl }: Project) {
  return useQuery(repositoryDetailsQueryOptions(id, remoteUrl));
}
