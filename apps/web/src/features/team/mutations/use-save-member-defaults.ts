import { toast } from "@szum-tech/design-system";
import type { Limits } from "@szumworks/shared/schemas/team";
import { useMutation } from "@tanstack/react-query";
import { queryClient, unwrap } from "~/lib/query-client";
import { memberDefaultsQueryOptions } from "../api/query-options";
import { saveMemberDefaults } from "../api/team";

export function useSaveMemberDefaults({ onSaved }: { onSaved(): void }) {
  return useMutation({
    mutationFn: (input: Limits) => unwrap(saveMemberDefaults(input)),
    onError: (error) => toast.error(error.message),
    onSuccess() {
      onSaved();
      return queryClient.invalidateQueries({ queryKey: memberDefaultsQueryOptions().queryKey });
    }
  });
}
