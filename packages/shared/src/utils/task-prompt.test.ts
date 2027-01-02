import { DEFAULT_LINES } from "@szumworks/shared/constants/project";
import type { Project } from "@szumworks/shared/schemas/project";
import type { Task } from "@szumworks/shared/schemas/task";
import type { Member } from "@szumworks/shared/schemas/team";
import { redactSecrets, taskPrompt } from "@szumworks/shared/utils/task-prompt";
import { expect, test } from "vitest";

const PROJECT: Project = {
  description: "",
  enabled: true,
  env: { API_TOKEN: "abc123", TZ: "UTC" },
  folderState: "ok",
  gateCommands: ["npm run lint"],
  id: "p",
  lines: DEFAULT_LINES,
  mainBranch: "main",
  modules: [
    {
      agents: {},
      dependsOn: [],
      gateCommands: ["npm test"],
      implementer: null,
      name: "Studio",
      path: "apps/studio",
      profileId: "nextjs",
      technology: "Next.js"
    },
    {
      agents: {},
      dependsOn: [],
      gateCommands: ["pytest"],
      implementer: null,
      name: "API",
      path: "apps/api",
      profileId: "python",
      technology: "Python"
    }
  ],
  name: "formlens",
  path: "/code/formlens",
  pathLabel: "/code/formlens",
  prepareCommand: "npm ci",
  remoteUrl: null,
  startCommand: "",
  startUrl: "",
  status: "ready"
};

const TASK: Task = {
  checkKind: null,
  createdAt: "2027-01-01T00:00:00.000Z",
  criteria: ["Plik CSV się pobiera"],
  dependsOn: [],
  description: "Dodaj eksport",
  id: "t",
  kind: "task",
  line: "features",
  localOnly: false,
  memberId: null,
  modulePaths: ["apps/studio"],
  parentId: null,
  parts: [],
  position: 0,
  priority: "medium",
  projectId: "p",
  state: "ready",
  title: "Eksport CSV",
  updatedAt: "2027-01-01T00:00:00.000Z"
};

function developer(name: string, paths: Array<string>, isDefault: boolean): Member {
  return {
    baseMissing: false,
    enabled: true,
    isDefault,
    scope: { kind: "modules", paths },
    settings: {
      base: { kind: "agent", ref: "frontend-team:frontend-developer" },
      description: "Dba o dostępność",
      name,
      role: "developer"
    }
  } as unknown as Member;
}

test("holds the goal, criteria, the chosen module's gate and its default developer", () => {
  const prompt = taskPrompt(TASK, PROJECT, [
    developer("Drugi", ["apps/studio"], false),
    developer("Programista Studio", ["apps/studio"], true),
    developer("Programista API", ["apps/api"], true)
  ]);

  expect(prompt).toContain("## Cel\nDodaj eksport");
  expect(prompt).toContain("- Plik CSV się pobiera");
  expect(prompt).toContain("Najpierw `npm ci` (w głównym folderze).");
  expect(prompt).toContain("- `npm run lint` (w głównym folderze)\n- `npm test` (w apps/studio)");
  expect(prompt).toContain("Programista Studio. Użyj subagenta `frontend-team:frontend-developer`. Dba o dostępność");
  expect(prompt).not.toMatch(/pytest|Drugi|Programista API/);
});

test("names secret variables without their values", () => {
  const prompt = taskPrompt(TASK, PROJECT, []);

  expect(prompt).toContain("- TZ=UTC");
  expect(prompt).toContain("- API_TOKEN (ustaw samodzielnie)");
  expect(prompt).not.toContain("abc123");
});

test.each([
  ["SMTP_PASS", "fakeval-smtp-901"],
  ["DB_PWD", "fakeval-pwd-902"],
  ["NPM_AUTH", "fakeval-auth-903"],
  ["REDIS_URL", "redis://:fakeval-redis-904@localhost:6379"],
  ["PRIVATE_PEM", "fakeval-pem-905"],
  ["SESSION_SALT", "fakeval-salt-906"],
  ["LOGIN_PIN", "48213"],
  ["ACCOUNT_PIN", "48214"],
  ["SUPPORT_CODE", "48215"]
])("keeps the value of %s on the machine", (name, value) => {
  const prompt = taskPrompt(TASK, { ...PROJECT, env: { [name]: value } }, []);

  expect(prompt).toContain(`- ${name} (ustaw samodzielnie)`);
  expect(prompt).not.toContain(value);
});

test("treats a task whose modules are gone as one for the whole project", () => {
  const prompt = taskPrompt({ ...TASK, modulePaths: ["gone"] }, PROJECT, []);

  expect(prompt).toBe(taskPrompt({ ...TASK, modulePaths: [] }, PROJECT, []));
});

test("redacts secrets a command printed, also the password inside an address", () => {
  const env = { REDIS_URL: "redis://:hunter2secret@localhost:6379", TZ: "UTC" };

  expect(redactSecrets("AUTH hunter2secret failed in UTC", env)).toBe("AUTH [REDIS_URL] failed in UTC");
});

test("shows a number only when its name says what it counts", () => {
  expect(taskPrompt(TASK, { ...PROJECT, env: { PORT: "3000" } }, [])).toContain("- PORT=3000");
});

test("redacts a password a command printed decoded", () => {
  const env = { ENC_URL: "redis://:fake%40enc-777@localhost:6379" };

  expect(redactSecrets("decoded fake@enc-777", env)).toBe("decoded [ENC_URL]");
});
