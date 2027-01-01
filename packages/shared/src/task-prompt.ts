import type { Project } from "./project.ts";
import type { Task } from "./task.ts";
import { BaseKind, inScope, type Member, MemberRole } from "./team.ts";

const LINE_NAMES = { discovery: "odkrywanie", features: "nowe funkcje", maintenance: "utrzymanie" };

/** Values of such variables stay on the machine: the prompt goes to a model. */
const SECRET_NAME = /key|token|secret|password|passwd|credential|dsn|database_url/i;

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
  const chosen = project.modules.filter(
    (module) => task.modulePaths.length === 0 || task.modulePaths.includes(module.path)
  );
  const gate = [
    ...project.gateCommands.map((command) => `- \`${command}\` (${where(".")})`),
    ...chosen.flatMap((module) => module.gateCommands.map((command) => `- \`${command}\` (${where(module.path)})`))
  ];
  const variables = Object.entries(project.env).map(([name, value]) =>
    SECRET_NAME.test(name) ? `- ${name} (ustaw samodzielnie)` : `- ${name}=${value}`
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
      ...(project.prepareCommand ? [`Najpierw \`${project.prepareCommand}\`.`] : []),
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
