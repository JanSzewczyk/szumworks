import { DEFAULT_LINES } from "@szumworks/shared/constants/project";
import type { ProjectInput } from "@szumworks/shared/schemas/project";
import { expect, test } from "vitest";

import { toInput, toValues } from "./project-form-values";

const INPUT: ProjectInput = {
  description: "",
  enabled: true,
  env: { SKIP_ENV_VALIDATION: "true", URL: "http://x/?a=b" },
  gateCommands: ["npm run check"],
  lines: DEFAULT_LINES,
  mainBranch: "main",
  modules: [
    {
      agents: {},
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
  prepareCommand: "npm ci",
  startCommand: "npm run dev",
  startUrl: "http://localhost:{port}"
};

test("the form gives back the project it was filled with", () => {
  expect(toInput(toValues(INPUT))).toEqual({ errors: null, input: INPUT });
});

test("blank command lines are dropped", () => {
  const values = toValues(INPUT);

  const result = toInput({ ...values, gateCommands: "\n npm test \n\n" });

  expect(result.input?.gateCommands).toEqual(["npm test"]);
});

test("puts an error on the field it belongs to", () => {
  const values = toValues(INPUT);
  const [module] = values.modules;
  if (!module) throw new Error("setup failed");

  const result = toInput({ ...values, env: "1BAD=x", modules: [{ ...module, dependsOn: ["../x"], path: "" }] });

  expect(result.errors).toEqual([
    { field: "env", message: "Niepoprawna nazwa zmiennej" },
    { field: "modules.0.dependsOn", message: "Ścieżka musi leżeć w repozytorium" },
    { field: "modules.0.path", message: "Podaj ścieżkę modułu" }
  ]);
});

test("an error of the module list is not tied to one module", () => {
  const values = toValues(INPUT);

  const result = toInput({ ...values, modules: [] });

  expect(result.errors?.map((error) => error.field)).toEqual(["modules.root"]);
});
