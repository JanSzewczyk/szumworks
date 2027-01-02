import path from "node:path";
import { MODULE_ROLES } from "@szumworks/shared/constants/team";
import {
  type ModuleAgents,
  type ModuleInput,
  type ProjectInput,
  ProjectInputSchema,
  type ScanSource
} from "@szumworks/shared/schemas/project";
import { ScanField } from "@szumworks/shared/types/project";
import { shareableEnv } from "@szumworks/shared/utils/task-prompt";
import { z } from "zod";
import { publishes } from "#engine/access";

const MAX_CONFLICTS = 5;
const MAX_CONFLICT_LENGTH = 300;

/** A shorter quote is found in almost any file, so it proves nothing. */
const MIN_QUOTED_CHARACTERS = 3;

const FoundSchema = z.object({
  file: z.string().describe("Path of the file, from the root of the repository"),
  quote: z.string().describe("One line of that file, copied exactly, which the value comes from"),
  value: z.string()
});

const CommandSchema = FoundSchema.extend({
  replaces: z
    .string()
    .nullable()
    .describe("The command of the current configuration that this one stands in for, otherwise null")
});

/** What the model fills in. Lenient on purpose: each value is judged on its own, so a bad one costs only itself. */
export const ScanAnswerSchema = z.object({
  conflicts: z.array(z.string()),
  gateCommands: z.array(CommandSchema),
  modules: z.array(
    z.object({
      agents: z.object({
        developer: z.string().nullable(),
        qa: z.string().nullable(),
        reviewer: z.string().nullable(),
        tester: z.string().nullable()
      }),
      dependsOn: z.array(FoundSchema),
      gateCommands: z.array(CommandSchema),
      name: z.string(),
      path: z.string(),
      technology: FoundSchema.nullable()
    })
  ),
  prepareCommand: FoundSchema.nullable(),
  startCommand: FoundSchema.nullable(),
  startUrl: FoundSchema.nullable(),
  variables: z.array(FoundSchema.omit({ value: true }).extend({ name: z.string(), value: z.string().nullable() }))
});

export type ScanAnswer = z.infer<typeof ScanAnswerSchema>;

type Found = z.infer<typeof FoundSchema>;

/** What the scanned commit and this computer have, which the answer is checked against. */
export type ScanFacts = {
  files: ReadonlyArray<string>;
  read(file: string): Promise<string>;
  agentNames: ReadonlySet<string>;
  /** Commands the scanned project has now, by the text the model was shown. */
  commands: ReadonlyMap<string, string>;
  /** The checkout the model read, which it may put before a path. */
  folder: string;
};

export type Rejected = { field: ScanField | "agent" | "module"; module: string | null; reason: string };

export type Proposal = Pick<
  ProjectInput,
  "env" | "gateCommands" | "modules" | "prepareCommand" | "startCommand" | "startUrl"
> & { conflicts: Array<string>; rejected: Array<Rejected>; sources: Array<ScanSource> };

function squash(text: string): string {
  return text.replaceAll(/\s+/g, " ").trim();
}

/** The line a quote starts on, or `null` when the text does not have it. Spaces and line breaks do not matter. */
export function lineOf(content: string, quote: string): number | null {
  const wanted = squash(quote);
  if (wanted.replaceAll(/[^\p{L}\p{N}]/gu, "").length < MIN_QUOTED_CHARACTERS) return null;
  const starts: Array<number> = [];
  let text = "";
  for (const line of content.split("\n")) {
    const own = squash(line);
    if (own !== "" && text !== "") text += " ";
    starts.push(text.length);
    text += own;
  }
  const at = text.indexOf(wanted);
  return at === -1 ? null : starts.findLastIndex((start) => start <= at) + 1;
}

function foldersOf(files: ReadonlyArray<string>): Set<string> {
  const folders = new Set(["."]);
  for (const file of files) {
    for (let folder = path.posix.dirname(file); !folders.has(folder); folder = path.posix.dirname(folder)) {
      folders.add(folder);
    }
  }
  return folders;
}

function relativePath(value: string, folder: string): string {
  const own = value.trim();
  const relative = own === folder || own.startsWith(`${folder}/`) ? own.slice(folder.length + 1) || "." : own;
  return path.posix.normalize(relative).replace(/(?<=.)\/$/, "");
}

/** Keeps of an answer only what the commit bears out. Nothing here knows any package manager or framework. */
export async function checkAnswer(answer: ScanAnswer, facts: ScanFacts): Promise<Proposal> {
  const known = new Set(facts.files);
  const folders = foldersOf(facts.files);
  const contents = new Map<string, Promise<string>>();
  const sources: Array<ScanSource> = [];
  const rejected: Array<Rejected> = [];

  function reject(field: Rejected["field"], module: string | null, reason: string): null {
    rejected.push({ field, module, reason });
    return null;
  }

  async function prove(
    { file, quote }: Pick<Found, "file" | "quote">,
    source: Pick<ScanSource, "field" | "module" | "value"> & { replaces?: string | null }
  ): Promise<string | null> {
    const own = relativePath(file, facts.folder);
    if (!known.has(own)) return reject(source.field, source.module, "no such file");
    const content = contents.get(own) ?? facts.read(own);
    contents.set(own, content);
    const line = lineOf(await content, quote);
    if (line === null) return reject(source.field, source.module, "the file does not have the quote");
    sources.push({ replaces: null, ...source, file: own, line });
    return source.value;
  }

  async function command(
    found: Found & { replaces?: string | null },
    field: ScanField,
    module: string | null
  ): Promise<string | null> {
    const shown = found.value.trim();
    const value = facts.commands.get(shown) ?? shown;
    if (value === "" || /[\r\n]/.test(value)) return reject(field, module, "not one line");
    if (publishes(value)) return reject(field, module, "publishes");
    const replaces = found.replaces ? (facts.commands.get(found.replaces.trim()) ?? null) : null;
    return prove(found, { field, module, replaces: replaces === value ? null : replaces, value });
  }

  async function commands(
    found: ReadonlyArray<Found & { replaces: string | null }>,
    module: string | null
  ): Promise<Array<string>> {
    const values: Array<string> = [];
    for (const item of found) {
      const value = await command(item, ScanField.GATE, module);
      if (value !== null && !values.includes(value)) values.push(value);
    }
    return values;
  }

  function agentsOf(chosen: ScanAnswer["modules"][number]["agents"], module: string): ModuleAgents {
    const agents: ModuleAgents = {};
    for (const role of MODULE_ROLES) {
      const name = chosen[role]?.trim();
      if (!name) continue;
      if (facts.agentNames.has(name)) agents[role] = name;
      else reject("agent", module, "no such agent");
    }
    return agents;
  }

  const places = new Map<string, ScanAnswer["modules"][number]>();
  for (const module of answer.modules) {
    const own = relativePath(module.path, facts.folder);
    if (!folders.has(own)) reject("module", own, "no such folder");
    else if (!places.has(own)) places.set(own, module);
  }

  const modules: Array<ModuleInput> = [];
  for (const [own, module] of places) {
    const dependsOn: Array<string> = [];
    for (const found of module.dependsOn) {
      const value = relativePath(found.value, facts.folder);
      if (value === own || dependsOn.includes(value)) continue;
      if (!places.has(value)) reject(ScanField.DEPENDS_ON, own, "no such module");
      else if (await prove(found, { field: ScanField.DEPENDS_ON, module: own, value })) dependsOn.push(value);
    }
    const technology = squash(module.technology?.value ?? "");
    modules.push({
      agents: agentsOf(module.agents, own),
      dependsOn,
      gateCommands: await commands(module.gateCommands, own),
      implementer: null,
      name: squash(module.name) || path.posix.basename(own),
      path: own,
      profileId: "other",
      technology:
        (module.technology && technology
          ? await prove(module.technology, { field: ScanField.TECHNOLOGY, module: own, value: technology })
          : null) ?? ""
    });
  }

  /** The root's own module already runs in the root. */
  const inRoot = new Set(modules.find((module) => module.path === ".")?.gateCommands);
  const gateCommands = (await commands(answer.gateCommands, null)).filter((value) => !inRoot.has(value));

  const env: ProjectInput["env"] = {};
  for (const { name, value, ...found } of answer.variables) {
    const isName = ProjectInputSchema.shape.env.safeParse({ [name]: "" }).success;
    if (!isName) reject(ScanField.ENV, null, "not a variable name");
    else if (await prove(found, { field: ScanField.ENV, module: null, value: name })) {
      env[name] = shareableEnv({ [name]: value ?? "" })[name] ?? "";
    }
  }

  const { prepareCommand, startCommand } = answer;
  const url = answer.startUrl?.value.trim() ?? "";
  const isUrl = ProjectInputSchema.shape.startUrl.safeParse(url).success;
  if (url && !isUrl) reject(ScanField.START_URL, null, "not a local address");
  const start = startCommand ? await command(startCommand, ScanField.START, null) : null;
  return {
    conflicts: answer.conflicts
      .map((text) => squash(text).slice(0, MAX_CONFLICT_LENGTH))
      .filter(Boolean)
      .slice(0, MAX_CONFLICTS),
    env,
    gateCommands,
    modules,
    prepareCommand: (prepareCommand ? await command(prepareCommand, ScanField.PREPARE, null) : null) ?? "",
    rejected,
    sources,
    startCommand: start ?? "",
    /** An address of nothing that starts says nothing. */
    startUrl:
      (answer.startUrl && start && url && isUrl
        ? await prove(answer.startUrl, { field: ScanField.START_URL, module: null, value: url })
        : null) ?? ""
  };
}
