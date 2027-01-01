import type { Project } from "@szumworks/shared/schemas/project";
import i18next from "i18next";
import type { Criterion, ParsedSlice } from "#specs/documents";

export type Module = Pick<Project["modules"][number], "dependsOn" | "name" | "path" | "technology">;

/** Modules in the order they have to be changed in: each after the ones it depends on. */
export function inOrder(paths: ReadonlyArray<string>, modules: ReadonlyArray<Module>): Array<string> {
  const ordered: Array<string> = [];
  const visited = new Set<string>();
  /** A dependency outside the run still says which of two modules comes first. */
  function visit(path: string): void {
    if (visited.has(path)) return;
    visited.add(path);
    for (const needed of modules.find((module) => module.path === path)?.dependsOn ?? []) visit(needed);
    if (paths.includes(path)) ordered.push(path);
  }
  for (const path of paths) visit(path);
  return ordered;
}

/** Ids that lead back to themselves. */
function cycleOf<T>(ids: ReadonlyArray<T>, next: (id: T) => ReadonlyArray<T>): Array<T> {
  const done = new Set<T>();
  function walk(id: T, trail: ReadonlyArray<T>): Array<T> {
    if (trail.includes(id)) return [...trail.slice(trail.indexOf(id)), id];
    if (done.has(id)) return [];
    for (const other of next(id)) {
      const found = walk(other, [...trail, id]);
      if (found.length > 0) return found;
    }
    done.add(id);
    return [];
  }
  for (const id of ids) {
    const found = walk(id, []);
    if (found.length > 0) return found;
  }
  return [];
}

/** Why a specification cannot be approved, or nothing. */
export function specProblems(criteria: ReadonlyArray<Criterion>): Array<string> {
  const ids = criteria.map((item) => item.id);
  const repeated = ids.filter((id, index) => ids.indexOf(id) !== index);
  return [
    ...(criteria.length === 0 ? [i18next.t("specs:noCriteria")] : []),
    ...(criteria.some((item) => item.text === "") ? [i18next.t("specs:emptyCriterion")] : []),
    ...(repeated.length > 0 ? [i18next.t("specs:repeatedCriteria", { ids: [...new Set(repeated)].join(", ") })] : [])
  ];
}

/**
 * Why a plan cannot be split into tasks, or nothing. The engine makes tasks of it without the user, so whatever it
 * could not carry out is refused here, in words the planner can work with.
 */
export function planProblems(
  slices: ReadonlyArray<ParsedSlice>,
  { criteria, modules }: { criteria: ReadonlyArray<Criterion>; modules: ReadonlyArray<Module> }
): Array<string> {
  if (slices.length === 0) return [i18next.t("specs:noSlices")];
  const problems: Array<string> = [];
  const numbers = slices.map((slice) => slice.number);
  const paths = new Set(modules.map((module) => module.path));
  const tasks = slices.flatMap((slice) => slice.tasks);

  if (numbers.some((number, index) => number !== index + 1)) problems.push(i18next.t("specs:sliceNumbers"));
  for (const slice of slices) {
    if (slice.title === "") problems.push(i18next.t("specs:sliceTitle", { slice: slice.number }));
    if (slice.tasks.length === 0) problems.push(i18next.t("specs:emptySlice", { slice: slice.number }));
    const missing = slice.dependsOn.filter((number) => !numbers.includes(number));
    if (missing.length > 0) {
      problems.push(i18next.t("specs:unknownSlice", { missing: missing.join(", "), slice: slice.number }));
    }
    if (slice.tasks.length > 0 && slice.tasks.every((task) => task.acceptance.length === 0)) {
      problems.push(i18next.t("specs:sliceWithoutCriteria", { slice: slice.number }));
    }
  }
  const unknownModules = [...new Set(tasks.map((task) => task.module).filter((name) => !paths.has(name)))];
  if (unknownModules.length > 0) {
    problems.push(
      i18next.t("specs:unknownModules", { known: [...paths].join(", "), names: unknownModules.join(", ") || "-" })
    );
  }

  const sliceCycle = cycleOf(numbers, (number) => slices.find((slice) => slice.number === number)?.dependsOn ?? []);
  if (sliceCycle.length > 0) problems.push(i18next.t("specs:sliceCycle", { slices: sliceCycle.join(" → ") }));
  const taskCycle = cycleOf(
    tasks.map((task) => task.id),
    (id) => tasks.find((task) => task.id === id)?.dependsOn ?? []
  );
  if (taskCycle.length > 0) problems.push(i18next.t("specs:taskCycle", { tasks: taskCycle.join(" → ") }));
  const moduleCycle = cycleOf(
    modules.map((module) => module.path),
    (path) => modules.find((module) => module.path === path)?.dependsOn ?? []
  );
  const isCycleUsed = moduleCycle.some((path) => tasks.some((task) => task.module === path));
  if (isCycleUsed) problems.push(i18next.t("specs:moduleCycle", { modules: moduleCycle.join(" → ") }));

  const ids = new Set(tasks.map((task) => task.id));
  const unknownTasks = tasks.flatMap((task) => task.dependsOn).filter((id) => !ids.has(id));
  if (ids.size !== tasks.length) problems.push(i18next.t("specs:repeatedTasks"));
  if (unknownTasks.length > 0) problems.push(i18next.t("specs:unknownTasks", { ids: unknownTasks.join(", ") }));

  const served = new Set(tasks.flatMap((task) => task.acceptance));
  const known = new Set(criteria.map((item) => item.id));
  const unserved = [...known].filter((id) => !served.has(id));
  const unknownCriteria = [...served].filter((id) => !known.has(id));
  if (unserved.length > 0) problems.push(i18next.t("specs:unservedCriteria", { ids: unserved.join(", ") }));
  if (unknownCriteria.length > 0) {
    problems.push(i18next.t("specs:unknownCriteria", { ids: unknownCriteria.join(", ") }));
  }
  return problems;
}
