import { useMutation } from "@tanstack/react-query";
import { checksQueryOptions } from "~/features/schedule";
import { queryClient } from "~/lib/query-client";
import { saveEach } from "~/utils/save-each";
import { configureCheck } from "../api/guard";
import type { GuardSave } from "../schemas/guard-project-values";

export function useSaveGuardProject(projectId: string) {
  return useMutation({
    mutationFn: (saves: Array<GuardSave>) =>
      saveEach(saves, ({ key, settings }) => configureCheck(projectId, key, settings)),
    onSettled: () => queryClient.invalidateQueries({ queryKey: checksQueryOptions().queryKey })
  });
}
