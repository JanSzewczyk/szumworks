import { Button, Tabs, TabsContent, TabsList, TabsTrigger } from "@szum-tech/design-system";
import { Link } from "@tanstack/react-router";
import { PlusIcon } from "lucide-react";
import { useTranslation } from "react-i18next";

import { foremanWork, useFactory } from "~/features/factory";
import { guardOverview } from "~/features/guard";
import { useProjects } from "~/features/projects";
import { useRuns } from "~/features/runs";
import { useRunCheck, useWatchedChecks } from "~/features/schedule";
import { useTasks } from "~/features/tasks";
import { useWork, useWorkOrder, WorkTab } from "~/features/work";
import { live, REFRESH_MS } from "~/lib/query-client";
import { useNow } from "~/utils/use-now";
import { AgentList } from "../components/agent-list";
import { BuiltInAgents } from "../components/built-in-agents";
import { useAgentCatalog } from "../queries/use-agent-catalog";
import { useMemberDefaults } from "../queries/use-member-defaults";
import { useTeams } from "../queries/use-teams";
import { useTemplates } from "../queries/use-templates";
import { listAgents } from "../utils/agent-list";
import { parseTeamTab, TEAM_TABS, type TeamTab } from "../utils/team-tab";

/** Runs and the state of the factory are read together, at the same pace: the state names runs that have just begun. */
const FACTORY_REFRESH_MS = 3000;

type AgentsPageProps = {
  tab: TeamTab;
  onTabChange(tab: TeamTab): void;
};

/** Everyone who can work in a project, with the two agents that are always there, and the work those two hand out. */
export function AgentsPage({ tab, onTabChange }: AgentsPageProps) {
  const { t } = useTranslation("team");
  const projects = useProjects(live(REFRESH_MS));
  const members = useTeams(projects, live(REFRESH_MS));
  const factory = useFactory(live(FACTORY_REFRESH_MS));
  const runs = useRuns(undefined, live(FACTORY_REFRESH_MS));
  const work = useWork(live(FACTORY_REFRESH_MS));
  const tasks = useTasks();
  const checks = useWatchedChecks();
  const templates = useTemplates();
  const catalog = useAgentCatalog();
  const limits = useMemberDefaults();
  /** An hour that has passed is not shown for long. */
  const now = useNow(tab === "work");
  const runCheck = useRunCheck();
  const order = useWorkOrder(work);

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-heading-h1">{t("title")}</h1>
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="ghost">
            <Link to="/team/catalog">{t("catalogLink")}</Link>
          </Button>
          <Button asChild>
            <Link params={{ templateId: "new" }} to="/team/templates/$templateId">
              <PlusIcon />
              {t("addTemplate")}
            </Link>
          </Button>
        </div>
      </div>
      <Tabs className="gap-8" onValueChange={(next) => onTabChange(parseTeamTab(next))} value={tab}>
        <TabsList className="border-border w-full justify-start border-b" variant="line">
          {TEAM_TABS.map((item) => (
            <TabsTrigger className="flex-none" key={item} value={item}>
              {t(`tabs.${item}`)}
            </TabsTrigger>
          ))}
        </TabsList>
        {/* Kept mounted, so changing the tab does not clear the search and the filter. */}
        <TabsContent className="flex flex-col gap-8 data-[state=inactive]:hidden" forceMount value="agents">
          <BuiltInAgents
            factory={factory}
            guard={guardOverview(projects, checks)}
            now={now}
            projects={projects}
            work={foremanWork(factory, { runs, work })}
          />
          <AgentList agents={listAgents(templates, { catalog, limits, members, runs })} />
        </TabsContent>
        <TabsContent className="flex flex-col gap-6" value="work">
          <WorkTab
            isFactoryOn={factory.enabled}
            now={now}
            onQueue={(check) => runCheck.mutate(check)}
            order={order}
            projects={projects}
            queueing={runCheck.isPending ? runCheck.variables : null}
            runs={runs}
            tasks={tasks}
          />
        </TabsContent>
      </Tabs>
    </>
  );
}
