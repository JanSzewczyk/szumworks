import type { FactoryLimits } from "@szumworks/shared/schemas/factory";
import { useMutation } from "@tanstack/react-query";
import { queryClient, unwrap } from "~/lib/query-client";
import { saveFactoryLimits } from "../api/factory";
import { factoryQueryOptions } from "../api/query-options";

export function useSaveFactoryLimits({ onSaved }: { onSaved(): void }) {
  return useMutation({
    mutationFn: (limits: FactoryLimits) => unwrap(saveFactoryLimits(limits)),
    onSuccess() {
      onSaved();
      return queryClient.invalidateQueries({ queryKey: factoryQueryOptions().queryKey });
    }
  });
}
