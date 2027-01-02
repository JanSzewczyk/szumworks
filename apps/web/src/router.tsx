import { GateStatus } from "@szumworks/shared/project";
import { isRunOpen, type RunSummary } from "@szumworks/shared/run";
import { ServiceError } from "@szumworks/shared/service-error";
import type { Task } from "@szumworks/shared/task";
import { type FetchQueryOptions, type QueryKey, useQueries, useSuspenseQuery } from "@tanstack/react-query";
import { createRootRoute, createRoute, createRouter, notFound, redirect } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";

import { live, queries, queryClient } from "./api/queries";
import { AppShell } from "./components/app-shell";
import { PageError, PageNotFound, PagePending } from "./components/load-states";
import { DashboardPage } from "./features/dashboard/dashboard-page";
import { FlowsPage } from "./features/flows/flows-page";
import { NewProjectPage } from "./features/projects/new-project-page";
import { ProjectPage } from "./features/projects/project-page";
import { ProjectsPage } from "./features/projects/projects-page";
import { RunPage } from "./features/runs/run-page";
import { RunsPage } from "./features/runs/runs-page";
import { SchedulePage } from "./features/schedule/schedule-page";
import { parseSettingsGroup, type SettingsGroup } from "./features/settings/settings-group";
import { SettingsPage } from "./features/settings/settings-page";
import { TasksPage } from "./features/tasks/tasks-page";
import { CatalogPage } from "./features/team/catalog-page";
import { MemberPage, NewMemberPage } from "./features/team/member-page";
import { NoProjects } from "./features/team/no-projects";
import { TeamPage } from "./features/team/team-page";
import { TemplatePage } from "./features/team/template-page";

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
    const members = useQueries({
      combine: (results) => results.flatMap((result) => result.data ?? []),
      queries: projects.map((project) => ({ ...queries.team(project.id), ...refreshing }))
    });
    return (
      <TasksPage
        board={board}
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
      load(queries.runs())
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

const flowsRoute = createRoute({
  component: FlowsPage,
  getParentRoute: () => rootRoute,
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
