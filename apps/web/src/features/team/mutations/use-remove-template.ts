import { useMutation } from "@tanstack/react-query";
import { queryClient, unwrap } from "~/lib/query-client";
import { templatesQueryOptions } from "../api/query-options";
import { removeTemplate } from "../api/team";

type Callbacks = {
  onError(error: Error): void;
  onRemoved(): Promise<void>;
};

export function useRemoveTemplate({ onError, onRemoved }: Callbacks) {
  return useMutation({
    mutationFn: (id: string) => unwrap(removeTemplate(id)),
    onError,
    onSuccess() {
      void queryClient.invalidateQueries({ queryKey: templatesQueryOptions().queryKey, refetchType: "none" });
      return onRemoved();
    }
  });
}
