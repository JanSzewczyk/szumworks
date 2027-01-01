import { type ModuleInput, type ProjectInput, ProjectInputSchema } from "@szumworks/shared";

import { ui } from "~/i18n/index.ts";

export type ModuleValues = Omit<ModuleInput, "gateCommands" | "dependsOn"> & {
  /** Identifies the module's fields while its path is being edited. */
  key: string;
  gateCommands: string;
  dependsOn: string;
};

/** The form keeps multi-value fields as the text the user types. */
export type ProjectValues = Omit<ProjectInput, "gateCommands" | "env" | "modules"> & {
  gateCommands: string;
  env: string;
  modules: Array<ModuleValues>;
};

function lines(text: string): Array<string> {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}

export function emptyModule(key: string): ModuleValues {
  return {
    dependsOn: "",
    gateCommands: "",
    implementer: null,
    key,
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
    modules: modules.map((module, index) => ({
      ...module,
      dependsOn: module.dependsOn.join(", "),
      gateCommands: module.gateCommands.join("\n"),
      key: `${index}:${module.path}`
    }))
  };
}

export type FormResult = { input: ProjectInput; errors: null } | { input: null; errors: Array<string> };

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
    modules: values.modules.map(({ key, ...module }) => ({
      ...module,
      dependsOn: module.dependsOn
        .split(",")
        .map((path) => path.trim())
        .filter(Boolean),
      gateCommands: lines(module.gateCommands)
    }))
  });
  if (parsed.success) return { errors: null, input: parsed.data };

  const errors = parsed.error.issues.map((issue) => {
    const [field, index] = issue.path;
    const where = field === "modules" && typeof index === "number" ? ui().projects.form.modulePrefix(index + 1) : "";
    return `${where}${issue.message}`;
  });
  return { errors: [...new Set(errors)], input: null };
}
