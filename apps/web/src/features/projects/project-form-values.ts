import { type ModuleInput, type ProjectInput, ProjectInputSchema } from "@szumworks/shared";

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
    key,
    path: "",
    name: "",
    technology: "",
    profileId: "other",
    gateCommands: "",
    dependsOn: "",
    implementer: null
  };
}

export function toValues(input: ProjectInput): ProjectValues {
  const { gateCommands, env, modules, ...rest } = input;
  return {
    ...rest,
    gateCommands: gateCommands.join("\n"),
    env: Object.entries(env)
      .map(([name, value]) => `${name}=${value}`)
      .join("\n"),
    modules: modules.map((module, index) => ({
      ...module,
      key: `${index}:${module.path}`,
      gateCommands: module.gateCommands.join("\n"),
      dependsOn: module.dependsOn.join(", ")
    }))
  };
}

export type FormResult = { input: ProjectInput; errors: null } | { input: null; errors: Array<string> };

export function toInput(values: ProjectValues): FormResult {
  const parsed = ProjectInputSchema.safeParse({
    ...values,
    gateCommands: lines(values.gateCommands),
    env: Object.fromEntries(
      lines(values.env).map((line) => {
        const [name = "", ...value] = line.split("=");
        return [name.trim(), value.join("=")];
      })
    ),
    modules: values.modules.map(({ key, ...module }) => ({
      ...module,
      gateCommands: lines(module.gateCommands),
      dependsOn: module.dependsOn
        .split(",")
        .map((path) => path.trim())
        .filter(Boolean)
    }))
  });
  if (parsed.success) return { input: parsed.data, errors: null };

  const errors = parsed.error.issues.map((issue) => {
    const [field, index] = issue.path;
    const where = field === "modules" && typeof index === "number" ? `Moduł ${index + 1}: ` : "";
    return `${where}${issue.message}`;
  });
  return { input: null, errors: [...new Set(errors)] };
}
