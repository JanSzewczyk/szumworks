import type { Template } from "@szumworks/shared/schemas/team";
import { useSuspenseQuery } from "@tanstack/react-query";
import { templatesQueryOptions } from "../api/query-options";

export function useTemplates(): Array<Template> {
  return useSuspenseQuery(templatesQueryOptions()).data;
}
