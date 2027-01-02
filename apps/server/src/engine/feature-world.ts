import { writeFileSync } from "node:fs";
import path from "node:path";
import type { AgentResult, Proof } from "@szumworks/shared/schemas/run";
import type { Task } from "@szumworks/shared/schemas/task";
import type { Member } from "@szumworks/shared/schemas/team";
import { TaskKind } from "@szumworks/shared/types/task";
import { MemberRole } from "@szumworks/shared/types/team";
import {
  addMember,
  addTask,
  CATALOG,
  decide,
  details,
  ok,
  put,
  result,
  sh,
  type Work,
  world
} from "#engine/test-world";

/** Three modules in a line, as in a real project: an API, its client made by a command, and a page. */
export const MODULES = ["apps/web", "packages/client", "apps/api"];

type SliceValues = {
  title: string;
  modules: Array<string>;
  acceptance?: Array<string>;
  dependsOn?: Array<number>;
};

export function specified(ids: Array<string> = ["AC1", "AC2"], openQuestions: Array<string> = []): Work {
  const spec = {
    criteria: ids.map((id) => ({ id, text: `Behaviour ${id}`, verifiedBy: "a test" })),
    decisions: [],
    dependencies: [],
    edgeCases: [],
    nonGoals: [],
    openQuestions,
    requirements: ["Greets"],
    stories: [],
    summary: "A greeting."
  };
  return () => result({ spec } as Partial<AgentResult>);
}

export function asks(question: string): Work {
  return () => result({ question, slices: [], spec: null, status: "question" } as Partial<AgentResult>);
}

export function plannedAs(slices: Array<SliceValues>, approach = "From the API to the page."): Work {
  const plan = { approach, changes: [], contracts: "GET /greeting", risks: [] };
  const content = slices.map(({ acceptance = ["AC1", "AC2"], dependsOn = [], modules, title }) => ({
    dependsOn,
    goal: `${title} works.`,
    tasks: modules.map((module) => ({
      acceptance,
      files: [`${module}/a.txt`],
      module,
      provides: [],
      scope: [`Change ${module}`],
      title: `${title} in ${module}`,
      uses: []
    })),
    title
  }));
  return () => result({ plan, slices: content } as Partial<AgentResult>);
}

export function found(openQuestions: Array<string> = [], values: Partial<AgentResult> = {}): Work {
  const research = { facts: ["A fact"], files: [], openQuestions, patterns: [], risks: [] };
  return () => result({ ...research, ...values } as Partial<AgentResult>);
}

/** A verdict that every criterion is met, each with the proof given for it. */
export function accepts(...proofs: Array<Proof>): Work {
  return ({ prompt }) => {
    const shown = [...new Set([...prompt.matchAll(/^(\d+)\. AC/gm)].map((match) => Number(match[1])))];
    const numbers = shown.length > 0 ? shown : proofs.map((_, index) => index + 1);
    const criteria = numbers.map((criterion, index) => ({
      criterion,
      evidence: "seen",
      met: true,
      proofs: proofs.slice(index, index + 1)
    }));
    return result({ criteria });
  };
}

/** Writes into the module the session works in, which its prompt names. */
export function changes(text: string, values?: Partial<AgentResult>): Work {
  return ({ cwd, prompt }) => {
    const module = /Your part is `(.+?)`/.exec(prompt)?.[1] ?? "";
    put(cwd, `${module}/a.txt`, `${text}\n`);
    return result(values);
  };
}

/** Turns the project into a monorepo and gives it everyone a feature needs. */
export function useMonorepo(): void {
  for (const module of MODULES) put(world.repo, `${module}/a.txt`, "hello\n");
  put(world.repo, "apps/api/greeting.test.txt", "greets politely\n");
  writeFileSync(path.join(world.repo, "check.sh"), "test -f deps && ! grep -rq BUG apps packages app\n");
  sh(world.repo, "add", ".");
  sh(world.repo, "commit", "--quiet", "-m", "modules");
  sh(world.repo, "push", "--quiet", "origin", "main");
  const project = ok(world.projects.find(world.task.projectId));
  const { folderState: _, id, pathLabel: __, remoteUrl, status: ___, ...input } = project;
  const needs: Record<string, Array<string>> = { "apps/web": ["packages/client"], "packages/client": ["apps/api"] };
  ok(
    world.projects.update(
      id,
      {
        ...input,
        modules: MODULES.map((module) => ({
          agents: {},
          dependsOn: needs[module] ?? [],
          gateCommands: ["! grep -q RED a.txt"],
          implementer: null,
          name: path.basename(module),
          path: module,
          profileId: "node",
          technology: ""
        }))
      },
      remoteUrl
    )
  );
  addMember(MemberRole.ARCHITECT, "planner");
  addMember(MemberRole.ARCHITECT, "critic");
  addMember(MemberRole.RESEARCHER, "surveyor");
  addMember(MemberRole.RESEARCHER, "analyst");
  addMember(MemberRole.QA, "qa");
  world.script.developer = [changes("good morning")];
  world.script.researcher = [found()];
  world.script.reviewer = [accepts()];
  world.script.architect = [specified(), plannedAs([{ modules: MODULES, title: "Greeting" }]), () => result()];
}

/** A member that runs a command instead of a model, for one module. */
export function addCommand(command: string, module: string): Member {
  const project = ok(world.projects.find(world.task.projectId));
  const overrides = {
    base: { kind: "command" as const, ref: command },
    description: "",
    name: "generator",
    role: MemberRole.DEVELOPER
  };
  const scope = { kind: "modules" as const, paths: [module] };
  const input = { enabled: true, isDefault: true, overrides, scope, templateId: null };
  return ok(world.team.createMember(project, input, CATALOG));
}

export function addFeature(title = "Polite greeting"): Task {
  return addTask(title, { criteria: [], kind: TaskKind.FEATURE, modulePaths: [] });
}

export async function start(task: Task): Promise<string> {
  const { id } = ok(await world.engine.start(task.id));
  await world.engine.idle(id);
  return id;
}

/** From the idea to its slices with everything approved at once. */
export async function prepare(feature: Task = addFeature()): Promise<Array<Task>> {
  const id = await start(feature);
  await decide(id, "approve");
  await decide(id, "approve");
  if (details(id).run.status !== "planned") throw new Error(JSON.stringify(details(id).steps.at(-1), null, 2));
  return world.tasks.slices(feature.id);
}

/** What the merge button does on GitHub: the change is on the main branch. */
export async function mergeRun(id: string): Promise<void> {
  world.github.ci = "passed";
  ok(await world.engine.merge(id));
  const commit = world.github.merged.at(-1) ?? "";
  sh(world.repo, "push", "--quiet", "origin", `${commit}:refs/heads/main`);
}

/** Each step as its place, its round and how it ended. */
export function stepsOf(id: string): Array<string> {
  return details(id).steps.map(
    ({ kind, modulePath, round, status }) =>
      `${kind}${modulePath ? `(${path.basename(modulePath)})` : ""}${round || ""}:${status}`
  );
}
