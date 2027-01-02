import type { Project } from "@szumworks/shared/schemas/project";
import type { Scope } from "@szumworks/shared/schemas/team";
import i18next from "i18next";

/** The names of the modules; a path stands for one the project no longer has. */
export function scopeLabel(scope: Scope, modules: Project["modules"]): string {
  if (scope.kind === "project") return i18next.t("team:wholeProject");
  return scope.paths.map((path) => modules.find((module) => module.path === path)?.name ?? path).join(", ");
}
