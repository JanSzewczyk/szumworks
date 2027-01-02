import { useProject } from "~/features/projects";
import { useAgentCatalog } from "./use-agent-catalog";
import { useMemberDefaults } from "./use-member-defaults";
import { useTemplates } from "./use-templates";

/** What a member form needs besides the member. */
export function useMemberData(projectId: string) {
  return {
    catalog: useAgentCatalog(),
    limits: useMemberDefaults(),
    project: useProject(projectId).project,
    templates: useTemplates()
  };
}
