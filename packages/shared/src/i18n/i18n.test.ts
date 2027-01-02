import { DEFAULT_LIMITS } from "@szumworks/shared/constants/team";
import { DEFAULT_LANGUAGE, Language } from "@szumworks/shared/i18n/language";
import { TaskInputSchema } from "@szumworks/shared/schemas/task";
import { resolveMember, settingsProblems } from "@szumworks/shared/utils/member";
import { taskPrompt } from "@szumworks/shared/utils/task-prompt";
import i18next from "i18next";
import { afterEach, expect, test } from "vitest";

afterEach(async () => {
  await i18next.changeLanguage(DEFAULT_LANGUAGE);
});

const EMPTY_TASK = {
  criteria: [],
  description: "",
  kind: "task",
  line: "maintenance",
  localOnly: false,
  memberId: null,
  modulePaths: [],
  priority: "medium",
  projectId: "p",
  state: "idea",
  title: ""
};

test("Polish is the default language", () => {
  expect(TaskInputSchema.safeParse(EMPTY_TASK).error?.issues[0]?.message).toBe("Podaj tytuł");
});

test("a schema message follows the language set after the schema was built", async () => {
  await i18next.changeLanguage(Language.EN);

  expect(TaskInputSchema.safeParse(EMPTY_TASK).error?.issues[0]?.message).toBe("Enter a title");
});

test("member problems are written in the current language", async () => {
  await i18next.changeLanguage(Language.EN);

  expect(settingsProblems(resolveMember(DEFAULT_LIMITS, null, {}).settings)).toEqual([
    "Enter a name",
    "A member without a base needs a description"
  ]);
});

test("the prompt for a task is written in the current language", async () => {
  await i18next.changeLanguage(Language.EN);
  const now = new Date().toISOString();

  const prompt = taskPrompt(
    {
      ...EMPTY_TASK,
      checkKind: null,
      createdAt: now,
      dependsOn: [],
      id: "t",
      kind: "task",
      line: "maintenance",
      parentId: null,
      parts: [],
      position: 0,
      priority: "medium",
      state: "idea",
      title: "T",
      updatedAt: now
    },
    {
      description: "",
      enabled: true,
      env: { SECRET_KEY: "abcdef" },
      folderState: "ok",
      gateCommands: ["npm test"],
      id: "p",
      lines: {
        discovery: { enabled: false, level: 0 },
        features: { enabled: false, level: 1 },
        maintenance: { enabled: false, level: 1 }
      },
      mainBranch: "main",
      modules: [],
      name: "Demo",
      path: "/demo",
      pathLabel: "/demo",
      prepareCommand: "",
      remoteUrl: null,
      startCommand: "",
      startUrl: "",
      status: "unchecked"
    },
    []
  );

  expect(prompt).toContain("Project: Demo (`/demo`), main branch `main`, line: maintenance.");
  expect(prompt).toContain("## Gate\n- `npm test` (in the root folder)");
  expect(prompt).toContain("- SECRET_KEY (set it yourself)");
});
