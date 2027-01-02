import { useProjects } from "~/features/projects";
import { useRuns } from "~/features/runs";
import { useTasks } from "~/features/tasks";
import { live, REFRESH_MS } from "~/lib/query-client";
import { useNow } from "~/utils/use-now";
import { ForemanHeader } from "../components/foreman-header";
import { ForemanOverview } from "../components/foreman-overview";
import { useSwitchFactory } from "../mutations/use-switch-factory";
import { useFactory } from "../queries/use-factory";
import { useRoutines } from "../queries/use-routines";

/** The factory acts on its own, so its state is asked for more often. */
const FACTORY_REFRESH_MS = 3000;

export function ForemanPage() {
  const factory = useFactory(live(FACTORY_REFRESH_MS));
  /** At the same pace: the state names runs that have just begun. */
  const runs = useRuns(undefined, live(FACTORY_REFRESH_MS));
  const routines = useRoutines(live(REFRESH_MS));
  const projects = useProjects(live(REFRESH_MS));
  const tasks = useTasks();
  const now = useNow(false);
  const toggle = useSwitchFactory();

  return (
    <>
      <ForemanHeader
        enabled={factory.enabled}
        onSwitch={(enabled) => toggle.mutate(enabled)}
        pending={toggle.isPending}
      />
      <ForemanOverview factory={factory} now={now} projects={projects} routines={routines} runs={runs} tasks={tasks} />
    </>
  );
}
