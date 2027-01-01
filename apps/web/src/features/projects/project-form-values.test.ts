import { DEFAULT_LINES, type ProjectInput } from "@szumworks/shared";
import { expect, test } from "vitest";

import { toInput, toValues } from "./project-form-values.ts";

const INPUT: ProjectInput = {
  enabled: true,
  env: { SKIP_ENV_VALIDATION: "true", URL: "http://x/?a=b" },
  gateCommands: ["npm run check"],
  lines: DEFAULT_LINES,
  mainBranch: "main",
  modules: [
    {
      dependsOn: ["packages/shared", "packages/ui"],
      gateCommands: ["npm run lint", "npm run test"],
      implementer: null,
      name: "web",
      path: "apps/web",
      profileId: "react",
      technology: "React"
    }
  ],
  name: "demo",
  path: "/repos/demo",
  prepareCommand: "npm ci"
};

test("the form gives back the project it was filled with", () => {
  expect(toInput(toValues(INPUT))).toEqual({ errors: null, input: INPUT });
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
