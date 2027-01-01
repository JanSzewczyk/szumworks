export const DEFAULT_SERVER_PORT = 4310;
export const DEV_WEB_PORT = 4311;

export const ApiPath = {
  SYSTEM_STATUS: "/api/system/status",
  PROJECTS: "/api/projects",
  PROJECT_SCAN: "/api/projects/scan",
  PROJECT_CLONE: "/api/projects/clone",
  PROFILES: "/api/profiles",
  AGENT_CATALOG: "/api/agent-catalog",
  NAME_CHECK: "/api/name-check",
  TEMPLATES: "/api/team-templates",
  MEMBERS: "/api/members",
  MEMBER_DEFAULTS: "/api/member-defaults"
} as const;
