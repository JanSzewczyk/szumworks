import { DEFAULT_LINES, type ProjectInput } from "@szumworks/shared";
import { expect, test } from "vitest";

import { toInput, toValues } from "./project-form-values.ts";

const INPUT: ProjectInput = {
  name: "demo",
  path: "/repos/demo",
  mainBranch: "main",
  prepareCommand: "npm ci",
  gateCommands: ["npm run check"],
  env: { SKIP_ENV_VALIDATION: "true", URL: "http://x/?a=b" },
  lines: DEFAULT_LINES,
  enabled: true,
  modules: [
    {
      path: "apps/web",
      name: "web",
      technology: "React",
      profileId: "react",
      gateCommands: ["npm run lint", "npm run test"],
      dependsOn: ["packages/shared", "packages/ui"],
      implementer: null
    }
  ]
};

test("the form gives back the project it was filled with", () => {
  expect(toInput(toValues(INPUT))).toEqual({ input: INPUT, errors: null });
});

test("blank command lines are dropped", () => {
  const values = toValues(INPUT);

  const result = toInput({ ...values, gateCommands: "\n npm test \n\n" });

  expect(result.input?.gateCommands).toEqual(["npm test"]);
});

test("says which module is wrong", () => {
  const values = toValues(INPUT);
  const [module] = values.modules;
  if (!module) throw new Error("setup failed");

  const result = toInput({ ...values, modules: [{ ...module, path: "../x" }] });

  expect(result.errors).toEqual(["Moduł 1: Ścieżka musi leżeć w repozytorium"]);
});
