import { Button } from "@szum-tech/design-system";
import { Link } from "@tanstack/react-router";
import { PlusIcon } from "lucide-react";
import { useTranslation } from "react-i18next";

import { foremanWork, useFactory, useRoutines } from "~/features/factory";
import { guardOverview } from "~/features/guard";
import { useProjects } from "~/features/projects";
import { useRuns } from "~/features/runs";
import { useWatchedChecks } from "~/features/schedule";
import { live, REFRESH_MS } from "~/lib/query-client";
import { useNow } from "~/utils/use-now";
import { AgentList } from "../components/agent-list";
import { BuiltInAgents } from "../components/built-in-agents";
import { useAgentCatalog } from "../queries/use-agent-catalog";
import { useMemberDefaults } from "../queries/use-member-defaults";
import { useTeams } from "../queries/use-teams";
import { useTemplates } from "../queries/use-templates";
import { listAgents } from "../utils/agent-list";

/** Runs and the state of the factory are read together, at the same pace: the state names runs that have just begun. */
const FACTORY_REFRESH_MS = 3000;

/** Everyone who can work in a project, with the two agents that are always there. */
export function AgentsPage() {
  const { t } = useTranslation("team");
  const projects = useProjects(live(REFRESH_MS));
  const members = useTeams(projects, live(REFRESH_MS));
  const factory = useFactory(live(FACTORY_REFRESH_MS));
  const runs = useRuns(undefined, live(FACTORY_REFRESH_MS));
  const routines = useRoutines(live(REFRESH_MS));
  const checks = useWatchedChecks();
  const templates = useTemplates();
  const catalog = useAgentCatalog();
  const limits = useMemberDefaults();
  const now = useNow(false);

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
      <BuiltInAgents
        factory={factory}
        guard={guardOverview(projects, checks)}
        now={now}
        projects={projects}
        work={foremanWork(factory, { routines, runs }, now)}
      />
      <AgentList agents={listAgents(templates, { catalog, limits, members, runs })} />
    </>
  );
}
