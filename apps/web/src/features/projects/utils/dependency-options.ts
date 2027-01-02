import type { ModuleValues } from "../schemas/project-form-values";

type DependencyOption = { path: string; name: string };

/** The modules one can depend on, and what it depends on that is no module any more, so it can be taken off. */
export function dependencyOptions(
  modules: ReadonlyArray<Pick<ModuleValues, "name" | "path">>,
  index: number,
  chosen: ReadonlyArray<string>
): Array<DependencyOption> {
  const options = new Map<string, string>();
  for (const [other, { name, path }] of modules.entries()) {
    if (other !== index && path.trim()) options.set(path.trim(), name.trim() || path.trim());
  }
  for (const path of chosen) if (!options.has(path)) options.set(path, path);
  return [...options].map(([path, name]) => ({ name, path }));
}
