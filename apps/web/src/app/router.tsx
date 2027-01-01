import { ServiceError } from "@szumworks/shared/lib/service-error";
import type { RunSummary } from "@szumworks/shared/schemas/run";
import { type StatisticsFilter, StatisticsFilterSchema } from "@szumworks/shared/schemas/statistics";
import type { Task } from "@szumworks/shared/schemas/task";
import { CaseSet, CaseState, EvaluationStatus } from "@szumworks/shared/types/evaluation";
import { GateStatus } from "@szumworks/shared/types/project";
import { isRunOpen } from "@szumworks/shared/utils/run-status";
import { type FetchQueryOptions, type QueryKey, useQueries, useSuspenseQuery } from "@tanstack/react-query";
import { createRootRoute, createRoute, createRouter, notFound, redirect } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";

import { live, queries, queryClient } from "~/api/queries";
import { AppShell } from "~/app/layout/app-shell";
import { PageError, PageNotFound, PagePending } from "~/app/layout/load-states";
import { DashboardPage } from "~/features/dashboard/pages/dashboard-page";
import { EvaluationPage } from "~/features/evaluations/pages/evaluation-page";
import { EvaluationsPage } from "~/features/evaluations/pages/evaluations-page";
import { NewEvaluationPage } from "~/features/evaluations/pages/new-evaluation-page";
import { TrialRunPage } from "~/features/evaluations/pages/trial-run-page";
import { FlowsPage } from "~/features/flows/pages/flows-page";
import { NewProjectPage } from "~/features/projects/pages/new-project-page";
import { ProjectPage } from "~/features/projects/pages/project-page";
import { ProjectsPage } from "~/features/projects/pages/projects-page";
import { RunPage } from "~/features/runs/pages/run-page";
import { RunsPage } from "~/features/runs/pages/runs-page";
import { SchedulePage } from "~/features/schedule/pages/schedule-page";
import { SettingsPage } from "~/features/settings/pages/settings-page";
import { parseSettingsGroup, type SettingsGroup } from "~/features/settings/utils/settings-group";
import { StatisticsPage } from "~/features/statistics/pages/statistics-page";
import { parseStatisticsView, type StatisticsView } from "~/features/statistics/utils/statistics-view";
import { TasksPage } from "~/features/tasks/pages/tasks-page";
import { CatalogPage } from "~/features/team/pages/catalog-page";
import { MemberPage, NewMemberPage } from "~/features/team/pages/member-page";
import { NoProjects } from "~/features/team/pages/no-projects";
import { TeamPage } from "~/features/team/pages/team-page";
import { TemplatePage } from "~/features/team/pages/template-page";

const REFRESH_MS = 30_000;
const CHECK_RUNNING_MS = 3000;
const GATE_RUNNING_MS = 1500;
const RUN_OPEN_MS = 3000;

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

/** A list of runs moves on its own while any of them is open. */
function useRuns(): Array<RunSummary> {
  return useSuspenseQuery({
    ...queries.runs(),
    refetchInterval: (query) => (query.state.data?.some((run) => isRunOpen(run.status)) ? RUN_OPEN_MS : REFRESH_MS),
    refetchOnWindowFocus: true
  }).data;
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
  component: function DashboardRoute() {
    const { data: projects } = useSuspenseQuery({ ...queries.projects(), ...live(REFRESH_MS) });
    const { data: tasks } = useSuspenseQuery({ ...queries.tasks(), ...live(REFRESH_MS) });
    const { data: checks } = useSuspenseQuery({ ...queries.checks(), ...live(REFRESH_MS) });
    const { data: factory } = useSuspenseQuery({ ...queries.factory(), ...live(RUN_OPEN_MS) });
    return <DashboardPage checks={checks} factory={factory} projects={projects} runs={useRuns()} tasks={tasks} />;
  },
  getParentRoute: () => rootRoute,
  loader: () =>
    Promise.all([
      load(queries.projects()),
      load(queries.tasks()),
      load(queries.checks()),
      load(queries.runs()),
      load(queries.factory())
    ]),
  path: "/dashboard"
});

const tasksRoute = createRoute({
  component: function TasksRoute() {
    const navigate = tasksRoute.useNavigate();
    const openId = tasksRoute.useSearch().task;
    /** Paused while the panel is open: a task removed elsewhere would close it and drop the unsaved text. */
    function isOpen(list: Array<Task> = []): boolean {
      return openId === "new" || list.some((task) => task.id === openId);
    }
    const { data: tasks } = useSuspenseQuery({
      ...queries.tasks(),
      refetchInterval: (query) => (isOpen(query.state.data) ? false : REFRESH_MS),
      refetchOnWindowFocus: (query) => !isOpen(query.state.data)
    });
    const runs = useRuns();
    const refreshing = live(isOpen(tasks) ? null : REFRESH_MS);
    const { data: projects } = useSuspenseQuery({ ...queries.projects(), ...refreshing });
    const { data: board } = useSuspenseQuery({ ...queries.board(), ...refreshing });
    const { data: improvements } = useSuspenseQuery({ ...queries.improvements(), ...refreshing });
    const members = useQueries({
      combine: (results) => results.flatMap((result) => result.data ?? []),
      queries: projects.map((project) => ({ ...queries.team(project.id), ...refreshing }))
    });
    return (
      <TasksPage
        board={board}
        improvements={improvements}
        members={members}
        onOpenChange={(task) => void navigate({ replace: true, search: task ? { task } : {} })}
        openId={openId}
        projects={projects}
        runs={runs}
        tasks={tasks}
      />
    );
  },
  getParentRoute: () => rootRoute,
  loader: async () => {
    const [projects] = await Promise.all([
      load(queries.projects()),
      load(queries.tasks()),
      load(queries.board()),
      load(queries.runs()),
      load(queries.improvements())
    ]);
    await Promise.all(projects.map((project) => load(queries.team(project.id))));
  },
  path: "/tasks",
  validateSearch: (search: Record<string, unknown>): { task?: string } =>
    typeof search.task === "string" ? { task: search.task } : {}
});

const runsRoute = createRoute({
  component: function RunsRoute() {
    return <RunsPage runs={useRuns()} />;
  },
  getParentRoute: () => rootRoute,
  loader: () => load(queries.runs()),
  path: "/runs"
});

const runRoute = createRoute({
  component: function RunRoute() {
    const { runId } = runRoute.useParams();
    /** The page also listens to the run; this covers a connection that does not come back. */
    const { data: details } = useSuspenseQuery({ ...queries.run(runId), ...live(REFRESH_MS) });
    return <RunPage details={details} key={runId} />;
  },
  getParentRoute: () => rootRoute,
  loader: ({ params }) => load(queries.run(params.runId)),
  path: "/runs/$runId"
});

const scheduleRoute = createRoute({
  component: function ScheduleRoute() {
    const { data: checks } = useSuspenseQuery({
      ...queries.checks(),
      refetchInterval: (query) => (query.state.data?.some((check) => check.running) ? CHECK_RUNNING_MS : REFRESH_MS),
      refetchOnWindowFocus: true
    });
    const { data: projects } = useSuspenseQuery({ ...queries.projects(), ...live(REFRESH_MS) });
    const { data: routines } = useSuspenseQuery({ ...queries.routines(), ...live(REFRESH_MS) });
    const { data: factory } = useSuspenseQuery({ ...queries.factory(), ...live(REFRESH_MS) });
    const members = useQueries({
      combine: (results) => results.flatMap((result) => result.data ?? []),
      queries: projects.map((project) => queries.team(project.id))
    });
    return (
      <SchedulePage
        checks={checks}
        factoryEnabled={factory.enabled}
        members={members}
        projects={projects}
        routines={routines}
      />
    );
  },
  getParentRoute: () => rootRoute,
  loader: async () => {
    const [projects] = await Promise.all([
      load(queries.projects()),
      load(queries.checks()),
      load(queries.factory()),
      load(queries.routines())
    ]);
    await Promise.all(projects.map((project) => load(queries.team(project.id))));
  },
  path: "/schedule"
});

const statisticsRoute = createRoute({
  component: function StatisticsRoute() {
    const navigate = statisticsRoute.useNavigate();
    const { view, ...filter } = statisticsRoute.useSearch();
    const { data } = useSuspenseQuery({ ...queries.statistics(filter), ...live(REFRESH_MS) });
    return (
      <StatisticsPage
        filter={filter}
        onFilterChange={(next) => void navigate({ replace: true, search: view ? { ...next, view } : next })}
        onViewChange={(next) => void navigate({ replace: true, search: { ...filter, view: next } })}
        statistics={data}
        view={parseStatisticsView(view)}
      />
    );
  },
  getParentRoute: () => rootRoute,
  loader: ({ deps }) => load(queries.statistics(deps)),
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
    const { data } = useSuspenseQuery({
      ...queries.evaluations(),
      refetchInterval: (query) =>
        query.state.data?.cases.some((item) => item.state === CaseState.CHECKING) ||
        query.state.data?.evaluations.some((item) => item.status === EvaluationStatus.RUNNING)
          ? RUN_OPEN_MS
          : REFRESH_MS,
      refetchOnWindowFocus: true
    });
    return (
      <EvaluationsPage
        data={data}
        onTabChange={(next) => void navigate({ replace: true, search: { tab: next } })}
        tab={tab ?? "evaluations"}
      />
    );
  },
  getParentRoute: () => rootRoute,
  loader: () => load(queries.evaluations()),
  path: "/evaluations",
  validateSearch: (search: Record<string, unknown>): { tab?: "cases" | "evaluations" } =>
    search.tab === "cases" ? { tab: "cases" } : {}
});

const newEvaluationRoute = createRoute({
  component: function NewEvaluationRoute() {
    const navigate = newEvaluationRoute.useNavigate();
    const search = newEvaluationRoute.useSearch();
    const { data: projects } = useSuspenseQuery(queries.projects());
    const { data: catalog } = useSuspenseQuery(queries.catalog());
    const { data: flows } = useSuspenseQuery(queries.flows());
    const { data } = useSuspenseQuery(queries.evaluations());
    const members = useQueries({
      combine: (results) => results.flatMap((result) => result.data ?? []),
      queries: projects.map((project) => queries.team(project.id))
    });
    const set = search.set ?? CaseSet.REGRESSION;
    const withCase = data.cases.find((item) => item.state === CaseState.READY && item.set === set);
    const projectId = search.projectId ?? withCase?.projectId ?? projects[0]?.id ?? "";
    return (
      <NewEvaluationPage
        cases={data.cases}
        catalog={catalog}
        flows={flows}
        key={`${projectId}:${set}`}
        members={members.filter((member) => member.projectId === projectId)}
        onScopeChange={(next) => void navigate({ replace: true, search: next })}
        projectId={projectId}
        projects={projects}
        set={set}
      />
    );
  },
  getParentRoute: () => rootRoute,
  loader: async () => {
    const [projects] = await Promise.all([
      load(queries.projects()),
      load(queries.catalog()),
      load(queries.evaluations()),
      load(queries.flows())
    ]);
    await Promise.all(projects.map((project) => load(queries.team(project.id))));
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
    const { data } = useSuspenseQuery({
      ...queries.evaluation(evaluationId),
      refetchInterval: (query) => (query.state.data?.status === EvaluationStatus.RUNNING ? RUN_OPEN_MS : REFRESH_MS),
      refetchOnWindowFocus: true
    });
    return <EvaluationPage evaluation={data} key={evaluationId} />;
  },
  getParentRoute: () => rootRoute,
  loader: ({ params }) => load(queries.evaluation(params.evaluationId)),
  path: "/evaluations/$evaluationId"
});

const trialRunRoute = createRoute({
  component: function TrialRunRoute() {
    const { runId } = trialRunRoute.useParams();
    const { data } = useSuspenseQuery({ ...queries.trialRun(runId), ...live(REFRESH_MS) });
    return <TrialRunPage details={data} key={runId} />;
  },
  getParentRoute: () => rootRoute,
  loader: ({ params }) => load(queries.trialRun(params.runId)),
  path: "/evaluations/runs/$runId"
});

const flowsRoute = createRoute({
  component: function FlowsRoute() {
    return <FlowsPage flows={useSuspenseQuery(queries.flows()).data} />;
  },
  getParentRoute: () => rootRoute,
  loader: () => load(queries.flows()),
  path: "/flows"
});

const projectsRoute = createRoute({
  component: function ProjectsRoute() {
    return <ProjectsPage projects={useSuspenseQuery(queries.projects()).data} />;
  },
  getParentRoute: () => rootRoute,
  loader: () => load(queries.projects()),
  path: "/projects"
});

const newProjectRoute = createRoute({
  component: function NewProjectRoute() {
    return <NewProjectPage profiles={useSuspenseQuery(queries.profiles()).data} />;
  },
  getParentRoute: () => rootRoute,
  loader: () => load(queries.profiles()),
  path: "/projects/new"
});

const projectRoute = createRoute({
  component: function ProjectRoute() {
    const { projectId } = projectRoute.useParams();
    const { data: details } = useSuspenseQuery({
      ...queries.project(projectId),
      refetchInterval: (query) =>
        query.state.data?.latestRun?.status === GateStatus.RUNNING ? GATE_RUNNING_MS : false,
      refetchOnWindowFocus: true
    });
    const { data: profiles } = useSuspenseQuery(queries.profiles());
    return <ProjectPage details={details} key={details.project.id} profiles={profiles} />;
  },
  getParentRoute: () => rootRoute,
  loader: ({ params }) => Promise.all([load(queries.project(params.projectId)), load(queries.profiles())]),
  path: "/projects/$projectId"
});

const teamRoute = createRoute({
  component: NoProjects,
  getParentRoute: () => rootRoute,
  loader: async () => {
    const [first] = await load(queries.projects());
    if (first) throw redirect({ params: { projectId: first.id }, to: "/team/$projectId" });
  },
  path: "/team"
});

const projectTeamRoute = createRoute({
  component: function ProjectTeamRoute() {
    const { t } = useTranslation("app");
    const { projectId } = projectTeamRoute.useParams();
    const { data: projects } = useSuspenseQuery(queries.projects());
    const { data: members } = useSuspenseQuery(queries.team(projectId));
    const { data: templates } = useSuspenseQuery(queries.templates());
    const { data: checks } = useSuspenseQuery(queries.checks());
    const { data: factory } = useSuspenseQuery(queries.factory());
    const runs = useRuns();
    const project = projects.find((item) => item.id === projectId);
    if (!project) return <PageNotFound data={t("noProject")} />;
    return (
      <TeamPage
        checks={checks.filter((check) => check.projectId === projectId)}
        factory={factory}
        key={project.id}
        members={members}
        project={project}
        projects={projects}
        runs={runs}
        templates={templates}
      />
    );
  },
  getParentRoute: () => rootRoute,
  loader: ({ params }) =>
    Promise.all([
      load(queries.projects()),
      load(queries.team(params.projectId)),
      load(queries.templates()),
      load(queries.checks()),
      load(queries.factory()),
      load(queries.runs())
    ]),
  path: "/team/$projectId"
});

/** What a member form needs besides the member. */
function useMemberData(projectId: string) {
  return {
    catalog: useSuspenseQuery(queries.catalog()).data,
    limits: useSuspenseQuery(queries.memberDefaults()).data,
    project: useSuspenseQuery(queries.project(projectId)).data.project,
    templates: useSuspenseQuery(queries.templates()).data
  };
}

function loadMemberData(projectId: string) {
  return Promise.all([
    load(queries.project(projectId)),
    load(queries.templates()),
    load(queries.catalog()),
    load(queries.memberDefaults())
  ]);
}

const newMemberRoute = createRoute({
  component: function NewMemberRoute() {
    return <NewMemberPage {...useMemberData(newMemberRoute.useParams().projectId)} />;
  },
  getParentRoute: () => rootRoute,
  loader: ({ params }) => loadMemberData(params.projectId),
  path: "/team/$projectId/new"
});

const memberRoute = createRoute({
  component: function MemberRoute() {
    const { t } = useTranslation("app");
    const { projectId, memberId } = memberRoute.useParams();
    const data = useMemberData(projectId);
    const runs = useRuns();
    const member = useSuspenseQuery(queries.team(projectId)).data.find((item) => item.id === memberId);
    if (!member) return <PageNotFound data={t("noMember")} />;
    return <MemberPage key={member.id} member={member} runs={runs} {...data} />;
  },
  getParentRoute: () => rootRoute,
  loader: ({ params }) =>
    Promise.all([loadMemberData(params.projectId), load(queries.team(params.projectId)), load(queries.runs())]),
  path: "/team/$projectId/$memberId"
});

const catalogRoute = createRoute({
  component: function CatalogRoute() {
    const { data: catalog } = useSuspenseQuery(queries.catalog());
    const { data: findings } = useSuspenseQuery(queries.nameCheck());
    const { data: projects } = useSuspenseQuery(queries.projects());
    const members = useQueries({
      combine: (results) => results.flatMap((result) => result.data ?? []),
      queries: projects.map((project) => queries.team(project.id))
    });
    return <CatalogPage catalog={catalog} findings={findings} members={members} projects={projects} />;
  },
  getParentRoute: () => rootRoute,
  loader: async () => {
    const [, , projects] = await Promise.all([
      load(queries.catalog()),
      load(queries.nameCheck()),
      load(queries.projects())
    ]);
    await Promise.all(projects.map((project) => load(queries.team(project.id))));
  },
  path: "/team/catalog"
});

const templateRoute = createRoute({
  component: function TemplateRoute() {
    const { t } = useTranslation("app");
    const { templateId } = templateRoute.useParams();
    const { data: templates } = useSuspenseQuery(queries.templates());
    const { data: catalog } = useSuspenseQuery(queries.catalog());
    const { data: limits } = useSuspenseQuery(queries.memberDefaults());
    const template = templates.find((item) => item.id === templateId) ?? null;
    if (!template && templateId !== "new") return <PageNotFound data={t("noTemplate")} />;
    return <TemplatePage catalog={catalog} key={template?.id ?? "new"} limits={limits} template={template} />;
  },
  getParentRoute: () => rootRoute,
  loader: () => Promise.all([load(queries.templates()), load(queries.catalog()), load(queries.memberDefaults())]),
  path: "/team/templates/$templateId"
});

const settingsRoute = createRoute({
  component: function SettingsRoute() {
    const { data: status } = useSuspenseQuery(queries.systemStatus());
    const { data: profiles } = useSuspenseQuery(queries.profiles());
    const { data: limits } = useSuspenseQuery(queries.memberDefaults());
    const { data: catalog } = useSuspenseQuery(queries.catalog());
    const { data: language } = useSuspenseQuery(queries.language());
    const { data: factory } = useSuspenseQuery(queries.factory());
    const navigate = settingsRoute.useNavigate();
    return (
      <SettingsPage
        catalog={catalog}
        factory={factory}
        group={parseSettingsGroup(settingsRoute.useSearch().group)}
        language={language.language}
        limits={limits}
        onGroupChange={(group) => void navigate({ replace: true, search: { group } })}
        profiles={profiles}
        status={status}
      />
    );
  },
  getParentRoute: () => rootRoute,
  loader: () =>
    Promise.all([
      load(queries.systemStatus()),
      load(queries.profiles()),
      load(queries.memberDefaults()),
      load(queries.catalog()),
      load(queries.language()),
      load(queries.factory())
    ]),
  path: "/settings",
  validateSearch: (search: Record<string, unknown>): { group?: SettingsGroup } =>
    search.group === undefined ? {} : { group: parseSettingsGroup(search.group) }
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
    statisticsRoute,
    evaluationsRoute,
    newEvaluationRoute,
    evaluationRoute,
    trialRunRoute,
    projectsRoute,
    newProjectRoute,
    projectRoute,
    teamRoute,
    projectTeamRoute,
    newMemberRoute,
    memberRoute,
    templateRoute,
    catalogRoute,
    settingsRoute
  ])
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
