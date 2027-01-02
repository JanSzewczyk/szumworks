import type { FactoryLimits } from "@szumworks/shared/schemas/factory";
import { useMutation } from "@tanstack/react-query";
import { workQueryOptions } from "~/features/work";
import { queryClient, unwrap } from "~/lib/query-client";
import { saveFactoryLimits } from "../api/factory";
import { factoryQueryOptions } from "../api/query-options";

export function useSaveFactoryLimits({ onSaved }: { onSaved(): void }) {
  return useMutation({
    mutationFn: (limits: FactoryLimits) => unwrap(saveFactoryLimits(limits)),
    onSuccess() {
      onSaved();
      return Promise.all([
        queryClient.invalidateQueries({ queryKey: factoryQueryOptions().queryKey }),
        queryClient.invalidateQueries({ queryKey: workQueryOptions().queryKey })
      ]);
    }
  });
}
