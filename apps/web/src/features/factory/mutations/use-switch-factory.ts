import { toast } from "@szum-tech/design-system";
import { useMutation } from "@tanstack/react-query";
import { runsQueryOptions } from "~/features/runs";
import { workQueryOptions } from "~/features/work";
import { queryClient, unwrap } from "~/lib/query-client";
import { switchFactory } from "../api/factory";
import { factoryQueryOptions } from "../api/query-options";

export function useSwitchFactory() {
  return useMutation({
    mutationFn: (enabled: boolean) => unwrap(switchFactory(enabled)),
    onError: (error) => toast.error(error.message),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: factoryQueryOptions().queryKey }),
        queryClient.invalidateQueries({ queryKey: workQueryOptions().queryKey }),
        queryClient.invalidateQueries({ queryKey: runsQueryOptions().queryKey })
      ])
  });
}
