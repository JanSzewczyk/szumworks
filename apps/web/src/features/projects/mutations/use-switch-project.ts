import type { Project } from "@szumworks/shared/schemas/project";
import { LineKind } from "@szumworks/shared/types/project";
import { useSetService } from "~/features/factory";

/** The switch of the project only: its lines stay as they are. */
export function useSwitchProject({ id, lines }: Project) {
  const { isPending, mutate } = useSetService(id);

  return {
    isPending,
    switchTo(enabled: boolean): void {
      mutate({
        enabled,
        lines: {
          [LineKind.DISCOVERY]: lines[LineKind.DISCOVERY].enabled,
          [LineKind.FEATURES]: lines[LineKind.FEATURES].enabled,
          [LineKind.MAINTENANCE]: lines[LineKind.MAINTENANCE].enabled
        }
      });
    }
  };
}
