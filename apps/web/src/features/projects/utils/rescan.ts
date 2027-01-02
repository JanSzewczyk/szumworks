import type { ModuleInput, ProjectInput } from "@szumworks/shared/schemas/project";

/** One thing the scan found otherwise than the project has it. */
export type Difference = {
  id: string;
  title:
    | "commandAdded"
    | "commandChanged"
    | "commandMissing"
    | "dependsOn"
    | "env"
    | "implementer"
    | "moduleAdded"
    | "moduleMissing"
    | "prepareAdded"
    | "prepareChanged"
    | "prepareMissing"
    | "profile"
    | "technology";
  area: "env" | "gate" | "module" | "prepare";
  /** Name of the module; `null` for the whole repository. */
  module: string | null;
  from: string | null;
  to: string | null;
  /** Whether it is chosen at first. What the scan merely did not find may have been written by hand. */
  chosen: boolean;
  apply(input: ProjectInput): ProjectInput;
};

/** A package manager's run of a script: `test` and `test:unit` are the scripts of `npm run test:unit`. */
function script(command: string): string | null {
  return /^(?:npm|pnpm|yarn|bun) run (\S+)$/.exec(command)?.[1] ?? null;
}

/**
 * Which missing command each added one replaces. Only what surely runs the same: the same script under another package
 * manager, then a bare script that got a variant (`test` is now `test:unit`). Anything else may be a command of its own.
 */
function replacements(missing: Array<string>, added: Array<string>): Array<[string, string]> {
  const rules: Array<(from: string, to: string) => boolean> = [
    (from, to) => from === to,
    (from, to) => to.startsWith(`${from}:`)
  ];
  const pairs: Array<[string, string]> = [];

  for (const replaces of rules) {
    for (const from of missing) {
      const name = script(from);
      if (name === null || pairs.some(([other]) => other === from)) continue;
      const to = added.find((command) => {
        const other = script(command);
        return other !== null && replaces(name, other) && !pairs.some(([, taken]) => taken === command);
      });
      if (to) pairs.push([from, to]);
    }
  }
  return pairs;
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
};

/** The same commands in another order are no difference. */
function commandDifferences({ module, current, scanned }: Gate): Array<Difference> {
  const proposed = new Set(scanned);
  const kept = new Set(current);
  const missing = current.filter((command) => !proposed.has(command));
  const added = scanned.filter((command) => !kept.has(command));

  function write(input: ProjectInput, change: (commands: Array<string>) => Array<string>): ProjectInput {
    return module
      ? withModule(input, module.path, (item) => ({ gateCommands: change(item.gateCommands) }))
      : { ...input, gateCommands: change(input.gateCommands) };
  }

  const changed = replacements(missing, added);

  function difference(title: Difference["title"], from: string | null, to: string | null) {
    return {
      area: "gate" as const,
      chosen: to !== null,
      from,
      id: JSON.stringify(["command", module?.path ?? null, from, to]),
      module: module?.name ?? null,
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

function moduleDifferences(current: ModuleInput, scanned: ModuleInput): Array<Difference> {
  const { path, name } = current;
  const differences: Array<Difference> = [];

  function add(
    title: "dependsOn" | "implementer" | "profile" | "technology",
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
      title,
      to: to || null
    });
  }

  /** An unknown technology is only the scan giving up, in whichever language it did. */
  if (scanned.profileId !== "other") {
    const { technology, profileId } = scanned;
    if (technology !== current.technology) add("technology", current.technology, technology, { technology });
    if (profileId !== current.profileId) add("profile", current.profileId, profileId, { profileId });
  }

  const { dependsOn, implementer } = scanned;
  const found = new Set(dependsOn);
  const known = new Set(current.dependsOn);
  const onlyAdds = current.dependsOn.every((item) => found.has(item));
  if (!onlyAdds || dependsOn.some((item) => !known.has(item))) {
    add("dependsOn", current.dependsOn.join(", "), dependsOn.join(", "), { dependsOn }, onlyAdds);
  }
  /** Read from `capabilities.yml` only: no form edits it. */
  if (implementer !== current.implementer) {
    add("implementer", current.implementer ?? "", implementer ?? "", { implementer });
  }

  return [
    ...differences,
    ...commandDifferences({ current: current.gateCommands, module: current, scanned: scanned.gateCommands })
  ];
}

/**
 * What the chosen differences would change. What the scan cannot know is never among them: the names, the folder, the
 * branch, the lines, the switch, the description, how the app starts and the values of variables. The gate of the whole
 * repository is only its guess, so it is proposed only to a project without one.
 */
export function rescanDifferences(project: ProjectInput, scanned: ProjectInput): Array<Difference> {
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
      title,
      to
    });
  }

  if (project.gateCommands.length === 0) {
    differences.push(...commandDifferences({ current: [], module: null, scanned: scanned.gateCommands }));
  }

  for (const [name, value] of Object.entries(scanned.env)) {
    if (name in project.env) continue;
    differences.push({
      apply: (input) => ({ ...input, env: { [name]: value, ...input.env } }),
      area: "env",
      chosen: true,
      from: null,
      id: JSON.stringify(["env", name]),
      module: null,
      title: "env",
      to: `${name}=${value}`
    });
  }

  const modules = new Map(project.modules.map((module) => [module.path, module]));
  for (const module of scanned.modules) {
    const current = modules.get(module.path);
    if (current) {
      differences.push(...moduleDifferences(current, module));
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
      title: "moduleMissing",
      to: null
    });
  }

  return differences;
}

export function applyDifferences(input: ProjectInput, differences: Array<Difference>): ProjectInput {
  return differences.reduce((result, difference) => difference.apply(result), input);
}
