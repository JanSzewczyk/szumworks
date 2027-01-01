import type { Project } from "./project.ts";
import type { Task } from "./task.ts";
import { BaseKind, inScope, type Member, MemberRole } from "./team.ts";

const LINE_NAMES = { discovery: "odkrywanie", features: "nowe funkcje", maintenance: "utrzymanie" };

/**
 * The prompt goes to a model and a task may go to GitHub, so a value leaves the machine only when both
 * its name and the value itself are plainly harmless. A list of secret names alone always misses one.
 */
const SECRET_NAME = /key|token|secret|pass|pwd|auth|private|salt|pem|cookie|credential|dsn/i;
const HARMLESS_VALUE =
  /^(true|false|on|off|yes|no|utc|[a-z]+\/[a-z_]+|test|development|production|staging|local|debug|info|warn|error)$/i;
/** A number may be a PIN or a code, so only one whose name says what it counts is shown. */
const COUNTED_NAME = /(^|_)(port|timeout|limit|workers|retries|concurrency|size|count|ms)(_|$)/i;

/** Shorter values would blank out ordinary words of a command's output. */
const SHORTEST_REDACTED = 4;

function isShareable(name: string, value: string): boolean {
  const harmless = HARMLESS_VALUE.test(value) || (/^\d{1,6}$/.test(value) && COUNTED_NAME.test(name));
  return harmless && !SECRET_NAME.test(name);
}

/** The password of an address, as written and as a program reads it. */
function passwordsIn(value: string): Array<string> {
  if (!URL.canParse(value)) return [];
  const { password } = new URL(value);
  try {
    return [password, decodeURIComponent(password)];
  } catch {
    return [password];
  }
}

/** Text a command printed, with the project's values that may not leave the machine replaced by names. */
export function redactSecrets(text: string, env: Record<string, string>): string {
  return Object.entries(env)
    .filter(([name, value]) => !isShareable(name, value))
    .flatMap(([name, value]) => [value, ...passwordsIn(value)].map((secret) => ({ name, secret })))
    .filter(({ secret }) => secret.length >= SHORTEST_REDACTED)
    .sort((a, b) => b.secret.length - a.secret.length)
    .reduce((result, { name, secret }) => result.replaceAll(secret, `[${name}]`), text);
}

function developersFor(members: Array<Member>, paths: Array<string>): Array<Member> {
  const developers = members.filter(
    (member) => member.enabled && !member.baseMissing && member.settings.role === MemberRole.DEVELOPER
  );
  const picked = paths.flatMap((path) => {
    const here = developers.filter((member) => inScope(member.scope, path));
    const chosen = here.find((member) => member.isDefault) ?? here[0];
    return chosen ? [chosen] : [];
  });
  return [...new Set(picked)];
}

function developerText({ settings }: Member): string {
  const { base, description, name } = settings;
  const use = {
    [BaseKind.AGENT]: `Użyj subagenta \`${base.ref}\`.`,
    [BaseKind.COMMAND]: `Polecenie programisty: \`${base.ref}\`.`,
    [BaseKind.NONE]: "",
    [BaseKind.SKILL]: `Użyj skilla \`${base.ref}\`.`
  }[base.kind];
  return [`${name}.`, use, description].filter(Boolean).join(" ");
}

function where(path: string): string {
  return path === "." ? "w głównym folderze" : `w ${path}`;
}

function section(title: string, lines: Array<string>): Array<string> {
  return lines.length > 0 ? ["", `## ${title}`, ...lines] : [];
}

/** A description of the task that Claude Code can start from without further context. */
export function taskPrompt(task: Task, project: Project, members: Array<Member>): string {
  const named = project.modules.filter((module) => task.modulePaths.includes(module.path));
  /** No module named, or only ones the project no longer has: the task is for the whole project. */
  const chosen = named.length > 0 ? named : project.modules;
  const gate = [
    ...project.gateCommands.map((command) => `- \`${command}\` (${where(".")})`),
    ...chosen.flatMap((module) => module.gateCommands.map((command) => `- \`${command}\` (${where(module.path)})`))
  ];
  const variables = Object.entries(project.env).map(([name, value]) =>
    isShareable(name, value) ? `- ${name}=${value}` : `- ${name} (ustaw samodzielnie)`
  );
  return [
    `# ${task.title}`,
    "",
    `Projekt: ${project.name} (\`${project.path}\`), gałąź główna \`${project.mainBranch}\`, linia: ${LINE_NAMES[task.line]}.`,
    ...section("Cel", task.description ? [task.description] : []),
    ...section(
      "Kryteria akceptacji",
      task.criteria.map((criterion) => `- ${criterion}`)
    ),
    ...section(
      "Moduły",
      chosen.map((module) => `- ${module.name} (\`${module.path}\`), ${module.technology}`)
    ),
    ...section("Bramka", [
      ...(project.prepareCommand ? [`Najpierw \`${project.prepareCommand}\` (${where(".")}).`] : []),
      ...gate,
      ...(gate.length > 0 ? ["Zadanie jest gotowe dopiero, gdy bramka przechodzi."] : [])
    ]),
    ...section("Zmienne środowiskowe", variables),
    ...section(
      "Programista",
      developersFor(
        members,
        chosen.map((module) => module.path)
      ).map(developerText)
    ),
    ""
  ].join("\n");
}
