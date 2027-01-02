import { toast } from "@szum-tech/design-system";
import type { Profile } from "@szumworks/shared/schemas/profile";
import { useMutation } from "@tanstack/react-query";
import { queryClient, unwrap } from "~/lib/query-client";
import { saveProfile } from "../api/projects";
import { profilesQueryOptions } from "../api/query-options";

export function useSaveProfile({ onSaved }: { onSaved(): void }) {
  return useMutation({
    mutationFn: (input: Profile) => unwrap(saveProfile(input)),
    onError: (error) => toast.error(error.message),
    onSuccess() {
      onSaved();
      return queryClient.invalidateQueries({ queryKey: profilesQueryOptions().queryKey });
    }
  });
}
