import type { ActivityOverview, ProjectActivity, ProjectEvent } from "@szumworks/shared/schemas/activity";
import type { GateRun, GateRunSummary, GateStep, Project } from "@szumworks/shared/schemas/project";

import { gateStep } from "~/test/gate-step";

const AT = "2026-03-02T10:00:00.000Z";

export function project(values: Partial<Project> = {}): Project {
  const line = { enabled: true, level: 1 };
  return {
    description: "",
    enabled: true,
    env: {},
    folderState: "ok",
    gateCommands: [],
    id: "store",
    lines: { discovery: line, features: line, maintenance: line },
    mainBranch: "main",
    modules: [
      {
        agents: {},
        dependsOn: [],
        gateCommands: ["npm run type-check", "npm run test"],
        implementer: null,
        name: "web",
        path: ".",
        profileId: "other",
        technology: "TypeScript"
      }
    ],
    name: "store",
    path: "/home/me/projects/store",
    pathLabel: "~/projects/store",
    prepareCommand: "npm ci",
    remoteUrl: "git@github.com:acme/store.git",
    startCommand: "",
    startUrl: "",
    status: "ready",
    ...values
  };
}

export function gateRun(status: GateRun["status"], statuses: Array<GateStep["status"]>): GateRun {
  const commands = ["npm ci", "npm run type-check", "npm run test"];
  return {
    commit: "41f78d7aa",
    finishedAt: status === "running" ? null : "2026-03-02T10:00:29.000Z",
    id: "gate",
    projectId: "store",
    ref: "origin/main",
    startedAt: AT,
    status,
    steps: statuses.map((value, index) => gateStep({ command: commands[index] ?? "npm run build", status: value }))
  };
}

export function gateRunSummary(values: Partial<GateRunSummary> = {}): GateRunSummary {
  return {
    commit: "47b7e32aa",
    failedCommand: null,
    finishedAt: "2026-03-01T09:00:31.000Z",
    id: "earlier",
    projectId: "store",
    ref: "origin/main",
    startedAt: "2026-03-01T09:00:00.000Z",
    status: "passed",
    ...values
  };
}

/** Local noon, so "today" and "yesterday" are the same in every time zone. */
export const NOW = new Date(2027, 0, 2, 12);

export const WEEKS = Array.from({ length: 13 }, (_, index) => new Date(2026, 9, 5 + index * 7).toISOString());

function weekly(values: Array<number>): Array<number> {
  return [...new Array<number>(WEEKS.length - values.length).fill(0), ...values];
}

export const EVENTS: Array<ProjectEvent> = [
  {
    at: new Date(2027, 0, 2, 11, 22).toISOString(),
    failedCommand: "npm run test",
    kind: "gate",
    status: "failed"
  },
  { at: new Date(2027, 0, 2, 9, 38).toISOString(), commit: "41f78d7", kind: "commit", subject: "drop the plugin" },
  {
    at: new Date(2027, 0, 1, 21, 33).toISOString(),
    checkKind: "names",
    kind: "check",
    message: "1 problem",
    outcome: "problem"
  },
  { at: new Date(2026, 11, 26, 10).toISOString(), kind: "task", taskId: "security", title: "Security alerts: 32" }
];

export function activity(values: Partial<ProjectActivity> = {}): ProjectActivity {
  return {
    checks: weekly([9, 22, 16]),
    commits: weekly([17, 34, 15]),
    events: EVENTS,
    gateStartedAt: null,
    projectId: "store",
    tasks: weekly([3, 6, 4]),
    ...values
  };
}

export function overview(projects: Array<ProjectActivity> = [activity()]): ActivityOverview {
  return { projects, weeks: WEEKS };
}
