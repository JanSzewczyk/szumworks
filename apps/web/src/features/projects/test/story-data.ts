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
    path: "/projects/store",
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
