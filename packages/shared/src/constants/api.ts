export const DEFAULT_SERVER_PORT = 4310;

export const DEV_WEB_PORT = 4311;

export const ApiPath = {
  AGENT_CATALOG: "/api/agent-catalog",
  AUTONOMY: "/api/autonomy",
  BOARD: "/api/board",
  CHECKS: "/api/checks",
  CLAUDE_USAGE: "/api/claude-usage",
  CONTAINER: "/api/container",
  DISCOVERY: "/api/discovery",
  EVALUATIONS: "/api/evaluations",
  FACTORY: "/api/factory",
  FLOWS: "/api/flows",
  FOLDERS: "/api/folders",
  IDENTITY: "/api/identity",
  IMPROVEMENTS: "/api/improvements",
  LANGUAGE: "/api/language",
  MEMBER_DEFAULTS: "/api/member-defaults",
  MEMBERS: "/api/members",
  NAME_CHECK: "/api/name-check",
  PROFILES: "/api/profiles",
  PROJECT_CLONE: "/api/projects/clone",
  PROJECT_SCAN: "/api/projects/scan",
  PROJECTS: "/api/projects",
  PROJECTS_FOLDER: "/api/projects-folder",
  PROJECTS_OVERVIEW: "/api/projects-overview",
  ROUTINES: "/api/routines",
  RUNS: "/api/runs",
  STATISTICS: "/api/statistics",
  SYSTEM_STATUS: "/api/system/status",
  TASKS: "/api/tasks",
  TEMPLATES: "/api/team-templates"
} as const;
