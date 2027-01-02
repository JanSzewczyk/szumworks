import { MODULE_ROLES } from "@szumworks/shared/constants/team";
import type {
  ModuleAgents,
  ModuleInput,
  ProjectInput,
  ScanResult,
  ScanSource
} from "@szumworks/shared/schemas/project";
import { ScanField } from "@szumworks/shared/types/project";

import { sourceOf } from "./scan-source";

/** One thing the scan found otherwise than the project has it. */
export type Difference = {
  id: string;
  title:
    | "agents"
    | "commandAdded"
    | "commandChanged"
    | "commandMissing"
    | "dependsOn"
    | "env"
    | "moduleAdded"
    | "moduleMissing"
    | "prepareAdded"
    | "prepareChanged"
    | "prepareMissing"
    | "startAdded"
    | "startChanged"
    | "startMissing"
    | "technology";
  area: "env" | "gate" | "module" | "prepare" | "start";
  /** Name of the module; `null` for the whole repository. */
  module: string | null;
  from: string | null;
  to: string | null;
  /** `file:line` the new value was read in. */
  source: string | null;
  /** Whether it is chosen at first. What the scan merely did not find may have been written by hand. */
  chosen: boolean;
  apply(input: ProjectInput): ProjectInput;
};

/** Which missing command each added one replaces, as the scan says. */
function replacements(
  missing: Array<string>,
  added: Array<string>,
  sources: ReadonlyArray<ScanSource>
): Array<[string, string]> {
  /** A command leaves its set once it is paired, so none is used twice. */
  const old = new Set(missing);
  const fresh = new Set(added);
  const pairs: Array<[string, string]> = [];
  for (const { replaces, value } of sources) {
    if (replaces === null || !old.has(replaces) || !fresh.has(value)) continue;
    old.delete(replaces);
    fresh.delete(value);
    pairs.push([replaces, value]);
  }
  return pairs;
}

function agentsText(agents: ModuleAgents): string {
  return [...new Set(MODULE_ROLES.flatMap((role) => agents[role] ?? []))].join(", ");
}

function withModule(input: ProjectInput, path: string, change: (module: ModuleInput) => Partial<ModuleInput>) {
  return {
    ...input,
    modules: input.modules.map((module) => (module.path === path ? { ...module, ...change(module) } : module))
  };
}

/** Puts a command after the nearest one that precedes it in the scan, since the order of a gate matters. */
function insert(commands: Array<string>, command: string, scanned: Array<string>): Array<string> {
  const present = new Set(commands);
  if (present.has(command)) return commands;
  const before = scanned.slice(0, scanned.indexOf(command)).findLast((item) => present.has(item));
  return commands.toSpliced(before === undefined ? 0 : commands.indexOf(before) + 1, 0, command);
}

type Gate = {
  /** `null` for the gate of the whole repository. */
  module: ModuleInput | null;
  current: Array<string>;
  scanned: Array<string>;
  sources: ReadonlyArray<ScanSource>;
};

/** The same commands in another order are no difference. */
function commandDifferences({ module, current, scanned, sources }: Gate): Array<Difference> {
  const place = module?.path ?? null;
  const proposed = new Set(scanned);
  const kept = new Set(current);
  const missing = current.filter((command) => !proposed.has(command));
  const added = scanned.filter((command) => !kept.has(command));

  function write(input: ProjectInput, change: (commands: Array<string>) => Array<string>): ProjectInput {
    return module
      ? withModule(input, module.path, (item) => ({ gateCommands: change(item.gateCommands) }))
      : { ...input, gateCommands: change(input.gateCommands) };
  }

  const changed = replacements(
    missing,
    added,
    sources.filter((source) => source.field === ScanField.GATE && source.module === place)
  );

  function difference(title: Difference["title"], from: string | null, to: string | null) {
    return {
      area: "gate" as const,
      chosen: to !== null,
      from,
      id: JSON.stringify(["command", place, from, to]),
      module: module?.name ?? null,
      source: to === null ? null : sourceOf(sources, ScanField.GATE, place, to),
      title,
      to
    };
  }

  return [
    ...changed.map(([from, to]) => ({
      ...difference("commandChanged", from, to),
      apply: (input: ProjectInput) =>
        write(input, (commands) => commands.map((command) => (command === from ? to : command)))
    })),
    ...added
      .filter((command) => !changed.some(([, to]) => to === command))
      .map((to) => ({
        ...difference("commandAdded", null, to),
        apply: (input: ProjectInput) => write(input, (commands) => insert(commands, to, scanned))
      })),
    ...missing
      .filter((command) => !changed.some(([from]) => from === command))
      .map((from) => ({
        ...difference("commandMissing", from, null),
        apply: (input: ProjectInput) => write(input, (commands) => commands.filter((command) => command !== from))
      }))
  ];
}

function moduleDifferences(
  current: ModuleInput,
  scanned: ModuleInput,
  sources: ReadonlyArray<ScanSource>
): Array<Difference> {
  const { path, name } = current;
  const differences: Array<Difference> = [];

  function add(
    title: "agents" | "dependsOn" | "technology",
    from: string,
    to: string,
    patch: Partial<ModuleInput>,
    chosen = true
  ): void {
    differences.push({
      apply: (input) => withModule(input, path, () => patch),
      area: "module",
      chosen,
      from: from || null,
      id: JSON.stringify([title, path]),
      module: name,
      source: title === "technology" ? sourceOf(sources, ScanField.TECHNOLOGY, path, to) : null,
      title,
      to: to || null
    });
  }

  const { technology } = scanned;
  if (technology && technology !== current.technology) {
    add("technology", current.technology, technology, { technology });
  }
  const agents = { ...current.agents, ...scanned.agents };
  if (MODULE_ROLES.some((role) => agents[role] !== current.agents[role])) {
    add("agents", agentsText(current.agents), agentsText(agents), { agents });
  }

  const { dependsOn } = scanned;
  const found = new Set(dependsOn);
  const known = new Set(current.dependsOn);
  const onlyAdds = current.dependsOn.every((item) => found.has(item));
  if (!onlyAdds || dependsOn.some((item) => !known.has(item))) {
    add("dependsOn", current.dependsOn.join(", "), dependsOn.join(", "), { dependsOn }, onlyAdds);
  }

  return [
    ...differences,
    ...commandDifferences({ current: current.gateCommands, module: current, scanned: scanned.gateCommands, sources })
  ];
}

/** The command and its address are one thing: either without the other starts nothing that can be reached. */
function startDifferences(
  project: ProjectInput,
  scanned: ProjectInput,
  sources: ReadonlyArray<ScanSource>
): Array<Difference> {
  const { startCommand } = scanned;
  const startUrl = scanned.startUrl || (startCommand === project.startCommand ? project.startUrl : "");
  if (startCommand === project.startCommand && startUrl === project.startUrl) return [];

  const from = [project.startCommand, project.startUrl].filter(Boolean).join("\n") || null;
  const to = [startCommand, startUrl].filter(Boolean).join("\n") || null;
  let title: Difference["title"] = "startChanged";
  if (from === null) title = "startAdded";
  if (to === null) title = "startMissing";
  return [
    {
      apply: (input) => ({ ...input, startCommand, startUrl }),
      area: "start",
      /** What starts the app well today is not worth risking for another way to start it. */
      chosen: from === null,
      from,
      id: "start",
      module: null,
      source: sourceOf(sources, ScanField.START, null, startCommand),
      title,
      to
    }
  ];
}

/**
 * What the chosen differences would change. What the scan cannot know is never among them: the names, the folder, the
 * branch, the lines, the switch, the description and the values of variables. An empty value only says that the scan
 * did not find one.
 */
export function rescanDifferences(
  project: ProjectInput,
  { input: scanned, sources }: Pick<ScanResult, "input" | "sources">
): Array<Difference> {
  const differences: Array<Difference> = [];

  if (project.prepareCommand !== scanned.prepareCommand) {
    const from = project.prepareCommand || null;
    const to = scanned.prepareCommand || null;
    let title: Difference["title"] = "prepareChanged";
    if (from === null) title = "prepareAdded";
    if (to === null) title = "prepareMissing";
    differences.push({
      apply: (input) => ({ ...input, prepareCommand: scanned.prepareCommand }),
      area: "prepare",
      chosen: to !== null,
      from,
      id: "prepare",
      module: null,
      source: sourceOf(sources, ScanField.PREPARE, null, scanned.prepareCommand),
      title,
      to
    });
  }

  differences.push(
    ...commandDifferences({ current: project.gateCommands, module: null, scanned: scanned.gateCommands, sources })
  );
  differences.push(...startDifferences(project, scanned, sources));

  for (const [name, value] of Object.entries(scanned.env)) {
    if (name in project.env || value === "") continue;
    differences.push({
      apply: (input) => ({ ...input, env: { [name]: value, ...input.env } }),
      area: "env",
      chosen: true,
      from: null,
      id: JSON.stringify(["env", name]),
      module: null,
      source: sourceOf(sources, ScanField.ENV, null, name),
      title: "env",
      to: `${name}=${value}`
    });
  }

  const modules = new Map(project.modules.map((module) => [module.path, module]));
  for (const module of scanned.modules) {
    const current = modules.get(module.path);
    if (current) {
      differences.push(...moduleDifferences(current, module, sources));
      continue;
    }
    differences.push({
      apply: (input) =>
        input.modules.some((item) => item.path === module.path)
          ? input
          : { ...input, modules: [...input.modules, module] },
      area: "module",
      chosen: true,
      from: null,
      id: JSON.stringify(["module", module.path]),
      module: module.name,
      source: null,
      title: "moduleAdded",
      to: [module.path, ...module.gateCommands].join("\n")
    });
  }

  for (const module of project.modules) {
    if (scanned.modules.some((item) => item.path === module.path)) continue;
    differences.push({
      apply: (input) => ({ ...input, modules: input.modules.filter((item) => item.path !== module.path) }),
      area: "module",
      chosen: false,
      from: module.path,
      id: JSON.stringify(["module", module.path]),
      module: module.name,
      source: null,
      title: "moduleMissing",
      to: null
    });
  }

  return differences;
}

export function applyDifferences(input: ProjectInput, differences: Array<Difference>): ProjectInput {
  return differences.reduce((result, difference) => difference.apply(result), input);
}
