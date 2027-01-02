import { ServiceError } from "@szumworks/shared/lib/service-error";
import { type StatisticsFilter, StatisticsFilterSchema } from "@szumworks/shared/schemas/statistics";
import { CaseSet } from "@szumworks/shared/types/evaluation";
import type { FetchQueryOptions, QueryKey } from "@tanstack/react-query";
import {
  createRootRoute,
  createRoute,
  createRouter,
  notFound,
  Outlet,
  redirect,
  useChildMatches
} from "@tanstack/react-router";
import i18next from "i18next";
import { useTranslation } from "react-i18next";

import { AppShell } from "~/app/layout/app-shell";
import { PageError, PageNotFound, PagePending } from "~/app/layout/load-states";
import { improvementsQueryOptions } from "~/features/autonomy";
import { boardQueryOptions } from "~/features/board";
import { DashboardPage } from "~/features/dashboard";
import {
  EvaluationPage,
  EvaluationsPage,
  evaluationQueryOptions,
  evaluationsQueryOptions,
  NewEvaluationPage,
  TrialRunPage
} from "~/features/evaluations";
import { ForemanPage, factoryQueryOptions, routinesQueryOptions } from "~/features/factory";
import {
  FlowEditPage,
  FlowPage,
  type FlowSearch,
  FlowsPage,
  flowsQueryOptions,
  parseFlowSearch
} from "~/features/flows";
import { GuardPage } from "~/features/guard";
import {
  activityQueryOptions,
  gateRunsQueryOptions,
  NewProjectPage,
  ProjectConfigPage,
  ProjectGatePage,
  ProjectLayout,
  ProjectOverviewPage,
  ProjectSchedulePage,
  ProjectsPage,
  projectQueryOptions,
  projectsFolderQueryOptions,
  projectsQueryOptions,
  TAB_PATHS,
  tabOfPath
} from "~/features/projects";
import { RunPage, RunsPage, runQueryOptions, runsQueryOptions, trialRunQueryOptions } from "~/features/runs";
import { checksQueryOptions, SchedulePage } from "~/features/schedule";
import {
  languageQueryOptions,
  parseSettingsGroup,
  type SettingsGroup,
  SettingsPage,
  systemStatusQueryOptions
} from "~/features/settings";
import {
  parseStatisticsView,
  StatisticsPage,
  type StatisticsView,
  statisticsQueryOptions
} from "~/features/statistics";
import { TasksPage, tasksQueryOptions } from "~/features/tasks";
import {
  AgentPage,
  AgentsPage,
  CatalogPage,
  catalogQueryOptions,
  MemberPage,
  memberDefaultsQueryOptions,
  NewMemberPage,
  nameCheckQueryOptions,
  parseTeamSearch,
  TeamPage,
  teamQueryOptions,
  templatesQueryOptions
} from "~/features/team";
import { workQueryOptions } from "~/features/work";
import { queryClient } from "~/lib/query-client";
import { parseBuiltInSearch } from "~/utils/built-in-tab";

/**
 * Loaders always ask the server: forms start from what they get, and a cached copy would show old values and
 * the next save would write them back.
 *
 * What the server does not have becomes the router's not-found, with the server's message. Without this the router
 * would still take the error for its own, because of `ServiceError.isNotFound`, and lose the message.
 */
async function load<T, K extends QueryKey>(query: FetchQueryOptions<T, Error, T, K>): Promise<T> {
  try {
    return await queryClient.fetchQuery({ ...query, staleTime: 0 });
  } catch (error) {
    if (error instanceof ServiceError && error.isNotFound) throw notFound({ data: error.message });
    throw error;
  }
}

const rootRoute = createRootRoute({ component: AppShell });

const indexRoute = createRoute({
  beforeLoad: () => {
    throw redirect({ to: "/dashboard" });
  },
  getParentRoute: () => rootRoute,
  path: "/"
});

const dashboardRoute = createRoute({
  component: DashboardPage,
  getParentRoute: () => rootRoute,
  loader: () =>
    Promise.all([
      load(projectsQueryOptions()),
      load(tasksQueryOptions()),
      load(checksQueryOptions()),
      load(runsQueryOptions()),
      load(factoryQueryOptions())
    ]),
  path: "/dashboard"
});

/** `?projectId=` narrows a list to one project. */
function projectSearch(search: Record<string, unknown>): { projectId?: string } {
  return typeof search.projectId === "string" ? { projectId: search.projectId } : {};
}

const tasksRoute = createRoute({
  component: function TasksRoute() {
    const navigate = tasksRoute.useNavigate();
    const { task, projectId } = tasksRoute.useSearch();
    return (
      <TasksPage
        onOpenChange={(next) => void navigate({ replace: true, search: { projectId, task: next } })}
        onProjectChange={(next) => void navigate({ replace: true, search: { projectId: next, task } })}
        openId={task}
        projectId={projectId}
      />
    );
  },
  getParentRoute: () => rootRoute,
  loader: async () => {
    const [projects] = await Promise.all([
      load(projectsQueryOptions()),
      load(tasksQueryOptions()),
      load(boardQueryOptions()),
      load(runsQueryOptions()),
      load(improvementsQueryOptions())
    ]);
    await Promise.all(projects.map((project) => load(teamQueryOptions(project.id))));
  },
  path: "/tasks",
  validateSearch: (search: Record<string, unknown>): { projectId?: string; task?: string } => ({
    ...projectSearch(search),
    ...(typeof search.task === "string" ? { task: search.task } : {})
  })
});

const runsRoute = createRoute({
  component: function RunsRoute() {
    const navigate = runsRoute.useNavigate();
    return (
      <RunsPage
        onProjectChange={(projectId) => void navigate({ replace: true, search: { projectId } })}
        projectId={runsRoute.useSearch().projectId}
      />
    );
  },
  getParentRoute: () => rootRoute,
  /** Annotated: `loader` is sorted before `loaderDeps`, so its type cannot be inferred from there. */
  loader: async ({ deps }: { deps: { projectId?: string | undefined } }) => {
    const projects = await load(projectsQueryOptions());
    await load(runsQueryOptions(projects.find((project) => project.id === deps.projectId)?.id));
  },
  loaderDeps: ({ search: { projectId } }) => ({ projectId }),
  path: "/runs",
  validateSearch: projectSearch
});

const runRoute = createRoute({
  component: function RunRoute() {
    const { runId } = runRoute.useParams();
    return <RunPage key={runId} runId={runId} />;
  },
  getParentRoute: () => rootRoute,
  loader: ({ params }) => load(runQueryOptions(params.runId)),
  path: "/runs/$runId"
});

const scheduleRoute = createRoute({
  component: SchedulePage,
  getParentRoute: () => rootRoute,
  loader: async () => {
    const [projects] = await Promise.all([
      load(projectsQueryOptions()),
      load(checksQueryOptions()),
      load(factoryQueryOptions()),
      load(routinesQueryOptions())
    ]);
    await Promise.all(projects.map((project) => load(teamQueryOptions(project.id))));
  },
  path: "/schedule"
});

const statisticsRoute = createRoute({
  component: function StatisticsRoute() {
    const navigate = statisticsRoute.useNavigate();
    const { view, ...filter } = statisticsRoute.useSearch();
    return (
      <StatisticsPage
        filter={filter}
        onFilterChange={(next) => void navigate({ replace: true, search: view ? { ...next, view } : next })}
        onViewChange={(next) => void navigate({ replace: true, search: { ...filter, view: next } })}
        view={parseStatisticsView(view)}
      />
    );
  },
  getParentRoute: () => rootRoute,
  loader: ({ deps }) => load(statisticsQueryOptions(deps)),
  loaderDeps: ({ search: { view, ...filter } }) => filter,
  path: "/statistics",
  validateSearch: (search: Record<string, unknown>): StatisticsFilter & { view?: StatisticsView } => {
    const filter = StatisticsFilterSchema.safeParse(search).data ?? {};
    return search.view === undefined ? filter : { ...filter, view: parseStatisticsView(search.view) };
  }
});

const evaluationsRoute = createRoute({
  component: function EvaluationsRoute() {
    const navigate = evaluationsRoute.useNavigate();
    const { tab } = evaluationsRoute.useSearch();
    return (
      <EvaluationsPage
        onTabChange={(next) => void navigate({ replace: true, search: { tab: next } })}
        tab={tab ?? "evaluations"}
      />
    );
  },
  getParentRoute: () => rootRoute,
  loader: () => load(evaluationsQueryOptions()),
  path: "/evaluations",
  validateSearch: (search: Record<string, unknown>): { tab?: "cases" | "evaluations" } =>
    search.tab === "cases" ? { tab: "cases" } : {}
});

const newEvaluationRoute = createRoute({
  component: function NewEvaluationRoute() {
    const navigate = newEvaluationRoute.useNavigate();
    return (
      <NewEvaluationPage
        onScopeChange={(next) => void navigate({ replace: true, search: next })}
        scope={newEvaluationRoute.useSearch()}
      />
    );
  },
  getParentRoute: () => rootRoute,
  loader: async () => {
    const [projects] = await Promise.all([
      load(projectsQueryOptions()),
      load(catalogQueryOptions()),
      load(evaluationsQueryOptions()),
      load(flowsQueryOptions())
    ]);
    await Promise.all(projects.map((project) => load(teamQueryOptions(project.id))));
  },
  path: "/evaluations/new",
  validateSearch: (search: Record<string, unknown>): { projectId?: string; set?: CaseSet } => {
    const set = Object.values(CaseSet).find((value) => value === search.set);
    return {
      ...(typeof search.projectId === "string" ? { projectId: search.projectId } : {}),
      ...(set ? { set } : {})
    };
  }
});

const evaluationRoute = createRoute({
  component: function EvaluationRoute() {
    const { evaluationId } = evaluationRoute.useParams();
    return <EvaluationPage evaluationId={evaluationId} key={evaluationId} />;
  },
  getParentRoute: () => rootRoute,
  loader: ({ params }) => load(evaluationQueryOptions(params.evaluationId)),
  path: "/evaluations/$evaluationId"
});

const trialRunRoute = createRoute({
  component: function TrialRunRoute() {
    const { runId } = trialRunRoute.useParams();
    return <TrialRunPage key={runId} runId={runId} />;
  },
  getParentRoute: () => rootRoute,
  loader: ({ params }) => load(trialRunQueryOptions(params.runId)),
  path: "/evaluations/runs/$runId"
});

const flowsRoute = createRoute({
  component: FlowsPage,
  getParentRoute: () => rootRoute,
  loader: () => load(flowsQueryOptions()),
  path: "/flows"
});

const flowRoute = createRoute({
  component: function FlowRoute() {
    const { t } = useTranslation("app");
    const navigate = flowRoute.useNavigate();
    const { flowId } = flowRoute.useParams();
    const { step, view } = flowRoute.useSearch();

    function show(next: FlowSearch): void {
      void navigate({ replace: true, resetScroll: false, search: (search) => ({ ...search, ...next }) });
    }

    return (
      <FlowPage
        fallback={<PageNotFound data={t("noFlow")} />}
        flowId={flowId}
        key={flowId}
        onStepChange={(next) => show({ step: next })}
        onViewChange={(next) => show({ view: next })}
        step={step}
        view={view}
      />
    );
  },
  getParentRoute: () => rootRoute,
  loader: () => load(flowsQueryOptions()),
  path: "/flows/$flowId",
  validateSearch: parseFlowSearch
});

const flowEditRoute = createRoute({
  component: function FlowEditRoute() {
    const navigate = flowEditRoute.useNavigate();
    const { flowId } = flowEditRoute.useParams();
    const { step, view } = flowEditRoute.useSearch();

    function show(next: FlowSearch): void {
      void navigate({ replace: true, resetScroll: false, search: (search) => ({ ...search, ...next }) });
    }

    return (
      <FlowEditPage
        fallback={<PageNotFound />}
        flowId={flowId}
        onStepChange={(next) => show({ step: next })}
        onViewChange={(next) => show({ view: next })}
        step={step}
        view={view}
      />
    );
  },
  getParentRoute: () => rootRoute,
  loader: () => load(flowsQueryOptions()),
  path: "/flows/$flowId/edit",
  validateSearch: parseFlowSearch
});

const projectsRoute = createRoute({
  component: ProjectsPage,
  getParentRoute: () => rootRoute,
  loader: () => Promise.all([load(projectsQueryOptions()), load(activityQueryOptions()), load(runsQueryOptions())]),
  path: "/projects"
});

const newProjectRoute = createRoute({
  component: NewProjectPage,
  getParentRoute: () => rootRoute,
  loader: () =>
    Promise.all([
      load(projectsQueryOptions()),
      load(activityQueryOptions()),
      load(runsQueryOptions()),
      /** The wizard says what went wrong itself, and still takes an address. */
      queryClient.prefetchQuery(projectsFolderQueryOptions())
    ]),
  path: "/projects/new"
});

const projectRoute = createRoute({
  component: function ProjectRoute() {
    const navigate = projectRoute.useNavigate();
    const { projectId } = projectRoute.useParams();
    const path = useChildMatches({ select: (matches) => matches[0]?.fullPath });
    return (
      <ProjectLayout
        key={projectId}
        onTabChange={(tab) => void navigate({ params: { projectId }, to: TAB_PATHS[tab] })}
        projectId={projectId}
        tab={tabOfPath(path)}
      >
        <Outlet />
      </ProjectLayout>
    );
  },
  getParentRoute: () => rootRoute,
  /** What the header and the tabs show; each page loads the rest of what it needs. */
  loader: ({ params }) =>
    Promise.all([load(projectQueryOptions(params.projectId)), load(checksQueryOptions()), load(runsQueryOptions())]),
  path: "/projects/$projectId"
});

const projectOverviewRoute = createRoute({
  component: function ProjectOverviewRoute() {
    return <ProjectOverviewPage projectId={projectOverviewRoute.useParams().projectId} />;
  },
  getParentRoute: () => projectRoute,
  loader: () => Promise.all([load(activityQueryOptions()), load(tasksQueryOptions())]),
  path: "/"
});

const projectGateRoute = createRoute({
  component: function ProjectGateRoute() {
    return <ProjectGatePage projectId={projectGateRoute.useParams().projectId} />;
  },
  getParentRoute: () => projectRoute,
  loader: ({ params }) => load(gateRunsQueryOptions(params.projectId)),
  path: "/gate"
});

const projectScheduleRoute = createRoute({
  component: function ProjectScheduleRoute() {
    return <ProjectSchedulePage projectId={projectScheduleRoute.useParams().projectId} />;
  },
  getParentRoute: () => projectRoute,
  loader: ({ params }) =>
    Promise.all([load(factoryQueryOptions()), load(routinesQueryOptions()), load(teamQueryOptions(params.projectId))]),
  path: "/schedule"
});

const projectConfigRoute = createRoute({
  component: function ProjectConfigRoute() {
    return <ProjectConfigPage projectId={projectConfigRoute.useParams().projectId} />;
  },
  getParentRoute: () => projectRoute,
  path: "/config"
});

const teamRoute = createRoute({
  component: function TeamRoute() {
    const navigate = teamRoute.useNavigate();
    const { dialog, tab } = teamRoute.useSearch();
    return (
      <AgentsPage
        isAdding={dialog === "add"}
        onAdd={() => void navigate({ resetScroll: false, search: { dialog: "add", tab } })}
        onAdded={() => navigate({ replace: true, resetScroll: false, search: {} })}
        onAddingClose={() => navigate({ replace: true, resetScroll: false, search: { tab } })}
        onTabChange={(tab) => void navigate({ replace: true, search: { tab } })}
        tab={tab ?? "agents"}
      />
    );
  },
  getParentRoute: () => rootRoute,
  loader: async () => {
    const [projects] = await Promise.all([
      load(projectsQueryOptions()),
      load(templatesQueryOptions()),
      load(catalogQueryOptions()),
      load(memberDefaultsQueryOptions()),
      load(factoryQueryOptions()),
      load(runsQueryOptions()),
      load(checksQueryOptions()),
      load(tasksQueryOptions()),
      load(workQueryOptions())
    ]);
    await Promise.all(projects.map((project) => load(teamQueryOptions(project.id))));
  },
  path: "/team",
  validateSearch: parseTeamSearch
});

const projectTeamRoute = createRoute({
  component: function ProjectTeamRoute() {
    const { t } = useTranslation("app");
    const { projectId } = projectTeamRoute.useParams();
    return <TeamPage fallback={<PageNotFound data={t("noProject")} />} key={projectId} projectId={projectId} />;
  },
  getParentRoute: () => rootRoute,
  loader: ({ params }) =>
    Promise.all([load(projectsQueryOptions()), load(teamQueryOptions(params.projectId)), load(runsQueryOptions())]),
  path: "/projects/$projectId/team"
});

/** What a member form needs besides the member. */
function loadMemberData(projectId: string) {
  return Promise.all([
    load(projectQueryOptions(projectId)),
    load(templatesQueryOptions()),
    load(catalogQueryOptions()),
    load(memberDefaultsQueryOptions())
  ]);
}

const newMemberRoute = createRoute({
  component: function NewMemberRoute() {
    return <NewMemberPage projectId={newMemberRoute.useParams().projectId} />;
  },
  getParentRoute: () => rootRoute,
  loader: ({ params }) => loadMemberData(params.projectId),
  path: "/projects/$projectId/team/new"
});

const memberRoute = createRoute({
  component: function MemberRoute() {
    const { t } = useTranslation("app");
    const { projectId, memberId } = memberRoute.useParams();
    return <MemberPage fallback={<PageNotFound data={t("noMember")} />} memberId={memberId} projectId={projectId} />;
  },
  getParentRoute: () => rootRoute,
  loader: ({ params }) =>
    Promise.all([loadMemberData(params.projectId), load(teamQueryOptions(params.projectId)), load(runsQueryOptions())]),
  path: "/projects/$projectId/team/$memberId"
});

const agentRoute = createRoute({
  component: function AgentRoute() {
    const { t } = useTranslation("app");
    const { agentId } = agentRoute.useParams();
    return <AgentPage agentId={agentId} fallback={<PageNotFound data={t("noTemplate")} />} key={agentId} />;
  },
  getParentRoute: () => rootRoute,
  loader: async ({ params: { agentId } }) => {
    const [templates, projects] = await Promise.all([load(templatesQueryOptions()), load(projectsQueryOptions())]);
    if (!templates.some(({ id }) => id === agentId)) {
      /** The team of a project used to be here: a saved address still leads to it. */
      if (!projects.some(({ id }) => id === agentId)) throw notFound({ data: i18next.t("app:noTemplate") });
      throw redirect({ params: { projectId: agentId }, replace: true, to: "/projects/$projectId/team" });
    }
    await Promise.all([
      load(catalogQueryOptions()),
      load(memberDefaultsQueryOptions()),
      load(runsQueryOptions()),
      ...projects.map((project) => load(teamQueryOptions(project.id)))
    ]);
  },
  path: "/team/$agentId"
});

/** The old addresses of the members of a project. */
const oldNewMemberRoute = createRoute({
  beforeLoad: ({ params }) => {
    throw redirect({ params, to: "/projects/$projectId/team/new" });
  },
  getParentRoute: () => rootRoute,
  path: "/team/$projectId/new"
});

const oldMemberRoute = createRoute({
  beforeLoad: ({ params }) => {
    throw redirect({ params, to: "/projects/$projectId/team/$memberId" });
  },
  getParentRoute: () => rootRoute,
  path: "/team/$projectId/$memberId"
});

/** An address with a project that is not there leads to the page without the dialog. */
async function requireDialogProject(projectId: string, to: "/team/foreman" | "/team/guard"): Promise<void> {
  const projects = await load(projectsQueryOptions());
  if (!projects.some(({ id }) => id === projectId)) throw redirect({ replace: true, search: { tab: "config" }, to });
}

const foremanRoute = createRoute({
  /** Here and not in the loader, which does not know the search: the dialog needs the team of its project. */
  beforeLoad: async ({ search }) => {
    if (search.project === undefined) return;
    await requireDialogProject(search.project, "/team/foreman");
    await load(teamQueryOptions(search.project));
  },
  component: function ForemanRoute() {
    const navigate = foremanRoute.useNavigate();
    const { project, tab } = foremanRoute.useSearch();
    return (
      <ForemanPage
        onProjectClose={() => void navigate({ replace: true, resetScroll: false, search: { tab: "config" } })}
        onTabChange={(tab) => void navigate({ replace: true, search: { tab } })}
        projectId={project}
        tab={tab ?? "overview"}
      />
    );
  },
  getParentRoute: () => rootRoute,
  loader: () =>
    Promise.all([
      load(factoryQueryOptions()),
      load(runsQueryOptions()),
      load(routinesQueryOptions()),
      load(projectsQueryOptions()),
      load(tasksQueryOptions()),
      load(workQueryOptions())
    ]),
  path: "/team/foreman",
  validateSearch: parseBuiltInSearch
});

const guardRoute = createRoute({
  /** The dialog starts from what the server has now, not from what the page showed before. */
  beforeLoad: async ({ search }) => {
    if (search.project === undefined) return;
    await requireDialogProject(search.project, "/team/guard");
    await load(checksQueryOptions());
  },
  component: function GuardRoute() {
    const navigate = guardRoute.useNavigate();
    const { project, tab } = guardRoute.useSearch();
    return (
      <GuardPage
        onProjectClose={() => void navigate({ replace: true, resetScroll: false, search: { tab: "config" } })}
        onTabChange={(tab) => void navigate({ replace: true, search: { tab } })}
        projectId={project}
        tab={tab ?? "overview"}
      />
    );
  },
  getParentRoute: () => rootRoute,
  loader: () => Promise.all([load(projectsQueryOptions()), load(checksQueryOptions())]),
  path: "/team/guard",
  validateSearch: parseBuiltInSearch
});

const catalogRoute = createRoute({
  component: CatalogPage,
  getParentRoute: () => rootRoute,
  loader: async () => {
    const [, , projects] = await Promise.all([
      load(catalogQueryOptions()),
      load(nameCheckQueryOptions()),
      load(projectsQueryOptions())
    ]);
    await Promise.all(projects.map((project) => load(teamQueryOptions(project.id))));
  },
  path: "/team/catalog"
});

/** The old addresses of the editor of agents. */
const templateRoute = createRoute({
  beforeLoad: ({ params: { templateId } }) => {
    if (templateId === "new") throw redirect({ replace: true, search: { dialog: "add" }, to: "/team" });
    throw redirect({ params: { agentId: templateId }, replace: true, to: "/team/$agentId" });
  },
  getParentRoute: () => rootRoute,
  path: "/team/templates/$templateId"
});

/** The group that became the foreman's configuration; an old address still names it. */
const MOVED_GROUP = "factory";

const settingsRoute = createRoute({
  beforeLoad: ({ search }) => {
    if (search.group === MOVED_GROUP) throw redirect({ search: { tab: "config" }, to: "/team/foreman" });
  },
  component: function SettingsRoute() {
    const navigate = settingsRoute.useNavigate();
    return (
      <SettingsPage
        group={parseSettingsGroup(settingsRoute.useSearch().group)}
        onGroupChange={(group) => void navigate({ replace: true, search: { group } })}
      />
    );
  },
  getParentRoute: () => rootRoute,
  loader: () =>
    Promise.all([
      load(systemStatusQueryOptions()),
      load(memberDefaultsQueryOptions()),
      load(catalogQueryOptions()),
      load(languageQueryOptions()),
      /** The row says what went wrong itself. */
      queryClient.prefetchQuery(projectsFolderQueryOptions())
    ]),
  path: "/settings",
  validateSearch: (search: Record<string, unknown>): { group?: SettingsGroup | typeof MOVED_GROUP } => {
    if (search.group === undefined) return {};
    return { group: search.group === MOVED_GROUP ? MOVED_GROUP : parseSettingsGroup(search.group) };
  }
});

export const router = createRouter({
  defaultErrorComponent: PageError,
  /** A kept match would render from the query cache before its loader has asked the server again. */
  defaultGcTime: 0,
  defaultNotFoundComponent: PageNotFound,
  defaultPendingComponent: PagePending,
  /** Data changes outside this page too, so a visit always loads it again. */
  defaultStaleTime: 0,
  routeTree: rootRoute.addChildren([
    indexRoute,
    dashboardRoute,
    tasksRoute,
    runsRoute,
    runRoute,
    scheduleRoute,
    flowsRoute,
    flowRoute,
    flowEditRoute,
    statisticsRoute,
    evaluationsRoute,
    newEvaluationRoute,
    evaluationRoute,
    trialRunRoute,
    projectsRoute,
    newProjectRoute,
    projectRoute.addChildren([projectOverviewRoute, projectGateRoute, projectScheduleRoute, projectConfigRoute]),
    projectTeamRoute,
    newMemberRoute,
    memberRoute,
    teamRoute,
    agentRoute,
    oldNewMemberRoute,
    oldMemberRoute,
    templateRoute,
    foremanRoute,
    guardRoute,
    catalogRoute,
    settingsRoute
  ])
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
