import { type ModuleInput, type ProjectInput, ProjectInputSchema } from "@szumworks/shared/schemas/project";
import i18next from "i18next";
import type { Resolver } from "react-hook-form";

import { fieldErrors, type Issue } from "~/utils/form-errors";

export type ModuleValues = Omit<ModuleInput, "gateCommands" | "dependsOn"> & {
  gateCommands: string;
  dependsOn: string;
};

/** The form keeps multi-value fields as the text the user types. */
export type ProjectValues = Omit<ProjectInput, "gateCommands" | "env" | "modules"> & {
  gateCommands: string;
  env: string;
  modules: Array<ModuleValues>;
};

/** What an edit does to the project as it is when it is saved. */
export type ProjectChange = (current: ProjectInput) => ProjectInput;

function lines(text: string): Array<string> {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}

export function emptyModule(): ModuleValues {
  return {
    dependsOn: "",
    gateCommands: "",
    implementer: null,
    name: "",
    path: "",
    profileId: "other",
    technology: ""
  };
}

export function toValues(input: ProjectInput): ProjectValues {
  const { gateCommands, env, modules, ...rest } = input;
  return {
    ...rest,
    env: Object.entries(env)
      .map(([name, value]) => `${name}=${value}`)
      .join("\n"),
    gateCommands: gateCommands.join("\n"),
    modules: modules.map((module) => ({
      ...module,
      dependsOn: module.dependsOn.join(", "),
      gateCommands: module.gateCommands.join("\n")
    }))
  };
}

/** The form field an issue belongs to: a list typed as text is one field. */
function fieldOf([field, index, moduleField]: ReadonlyArray<PropertyKey>): string {
  if (field !== "modules") return String(field);
  if (typeof index !== "number") return "modules.root";
  return `modules.${index}.${String(moduleField)}`;
}

export type FormResult = { input: ProjectInput; errors: null } | { input: null; errors: Array<Issue> };

export function toInput(values: ProjectValues): FormResult {
  const parsed = ProjectInputSchema.safeParse({
    ...values,
    env: Object.fromEntries(
      lines(values.env).map((line) => {
        const [name = "", ...value] = line.split("=");
        return [name.trim(), value.join("=")];
      })
    ),
    gateCommands: lines(values.gateCommands),
    modules: values.modules.map((module) => ({
      ...module,
      dependsOn: module.dependsOn
        .split(",")
        .map((path) => path.trim())
        .filter(Boolean),
      gateCommands: lines(module.gateCommands)
    }))
  });
  if (parsed.success) return { errors: null, input: parsed.data };

  const errors = parsed.error.issues.map((issue) => ({
    field: fieldOf(issue.path),
    /** A bad record key is reported with a message of Zod's own. */
    message: issue.code === "invalid_key" ? i18next.t("validation:envName") : issue.message
  }));
  return { errors, input: null };
}

export const projectResolver: Resolver<ProjectValues, unknown, ProjectInput> = (values) => {
  const result = toInput(values);
  return result.errors
    ? { errors: fieldErrors<ProjectValues>(result.errors), values: {} }
    : { errors: {}, values: result.input };
};
