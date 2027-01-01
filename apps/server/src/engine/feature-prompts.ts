import type { AgentResult, RunQuestion } from "@szumworks/shared/schemas/run";
import type { Module } from "#specs/plan-check";

/** What the steps that prepare a feature know about it. */
export type FeatureContext = {
  title: string;
  description: string;
  modules: ReadonlyArray<Module>;
  /** The documents as they are now, or `null` when there is none yet. */
  spec: string | null;
  questions: ReadonlyArray<RunQuestion>;
};

function part(title: string, body: string | null | undefined): Array<string> {
  return body?.trim() ? [`## ${title}\n\n${body.trim()}`] : [];
}

/** The closing tag inside the text would let it continue as an instruction. */
function document(name: string, body: string | null): Array<string> {
  return body?.trim()
    ? [`<document name="${name}">\n${body.trim().replaceAll("</document", "< /document")}\n</document>`]
    : [];
}

function join(parts: ReadonlyArray<string>): string {
  return parts.filter(Boolean).join("\n\n");
}

function idea({ description, title }: FeatureContext): string {
  return `# ${title}\n\n${description}`.trim();
}

function modulesText(modules: ReadonlyArray<Module>): string {
  return modules
    .map(({ dependsOn, name, path, technology }) => {
      const needs = dependsOn.length > 0 ? `, depends on ${dependsOn.map((item) => `\`${item}\``).join(", ")}` : "";
      return `- \`${path}\` (${[name, technology].filter(Boolean).join(", ")})${needs}`;
    })
    .join("\n");
}

function answers(questions: ReadonlyArray<RunQuestion>): string {
  return questions
    .filter((item) => item.answer !== null)
    .map((item) => `- Question: ${item.question}\n  Answer: ${item.answer}`)
    .join("\n");
}

/** What was wrong with the last version, from the server's own check, a reviewer or the user. */
export type Objection = { note: string | null; problems: string | null; findings: AgentResult["findings"] };

function objectionText({ findings, note, problems }: Objection): Array<string> {
  return [
    ...part("What the user wants changed", note),
    ...part("Why the last version was refused", problems),
    ...part("Findings of the review", findings.map((item) => `- [${item.severity}] ${item.text}`).join("\n"))
  ];
}

export function specificationPrompt(context: FeatureContext, objection: Objection): string {
  return join([
    idea(context),
    ...part("Modules of the project", modulesText(context.modules)),
    ...part("Already answered by the user", answers(context.questions)),
    ...document("spec.md", context.spec),
    ...objectionText(objection),
    `Write the specification of this feature together with the user. It says what the feature does and how that is checked, not how it is built.

- Look at the code only as far as you need to ask good questions. This is not the research yet.
- What you cannot settle from the description or the code and what changes the result for the user, ask: finish with the status \`question\`, \`spec\` null and ONE question, the most important one first. You will continue with the answer and may ask again. Ask at most five questions, and none when the description is clear. Do not ask about technical details.
- When you know enough, finish with the status \`done\` and the whole specification in \`spec\`, also when only a part of it changed.
- Each criterion is one observable behaviour that can be answered with yes or no, with the input and the expected result. Name them AC1, AC2 and so on. A criterion that exists keeps its id. In \`verifiedBy\` say how it will be proved: a test, a command or a look at the running app.
- Put into \`decisions\` what the user decided and what you chose yourself, each with who decided it. Put into \`nonGoals\` what one could expect and will not get.
- Leave \`openQuestions\` empty unless something must be settled by the research.`
  ]);
}

export function researchPrompt(context: FeatureContext, { history }: { history: string }): string {
  return join([
    idea(context),
    ...document("spec.md", context.spec),
    ...part("Modules of the project", modulesText(context.modules)),
    ...part("The latest commits, newest first", history),
    `The user has approved this specification. Do your part of the research for it, as your own instructions describe, and change nothing. Others look at the other sides at the same time.

- You have the files of this checkout and the list of commits above. There is no shell, no git and no network here, whatever your own instructions say, and that is no reason to stop: work with what you have and name in \`facts\` what could not be found out this way. Do not use the status \`blocked\`.
- Return facts with paths, each in one sentence: \`facts\`, \`files\` (path and why it matters), \`patterns\` to follow and \`risks\`. At most 40 lines together.
- Put into \`openQuestions\` only what the user has to decide and neither the specification nor the code answers, each as one question that can be understood on its own. Usually there is none. Do not use the status \`question\`.`
  ]);
}

export function planPrompt(
  context: FeatureContext,
  {
    objection,
    plan,
    research,
    tasks
  }: {
    research: ReadonlyArray<{ name: string; content: string }>;
    plan: string | null;
    tasks: string | null;
    objection: Objection;
  }
): string {
  return join([
    idea(context),
    ...document("spec.md", context.spec),
    ...research.flatMap(({ content, name }) => document(name, content)),
    ...part("Modules of the project", modulesText(context.modules)),
    ...document("plan.md", plan),
    ...document("tasks.md", tasks),
    ...objectionText(objection),
    `Write the plan for this approved specification, and split it into slices. Read the code the plan is about first, and change nothing.

- \`plan.approach\`: how it is built and why so, with the alternatives you rejected. \`plan.contracts\`: what modules share (endpoints, types, events) with its exact shape, who provides it and who uses it; empty when nothing is shared. \`plan.changes\`: every file with its module, whether it is new, and why. \`plan.risks\`: each with what is done about it.
- A slice is a part of the feature that works end to end and is useful or at least visible by itself, from the data to the screen. Each slice becomes its own pull request that is reviewed and merged alone, so keep it small, and a small feature is one slice. Never make a slice of one layer that nothing uses yet.
- \`dependsOn\` of a slice holds the numbers of the slices before it that it needs, counted from 1.
- A slice has one task for each module it changes, listed in the order of the modules' dependencies. \`module\` is exactly one of the paths above. Different people do them in separate sessions and see only their task, the specification and the code so far, so \`scope\` names concrete behaviour, \`files\` the expected paths, and \`uses\` and \`provides\` the exact signatures handed over.
- \`acceptance\` holds the ids of the criteria the task serves. Every criterion of the specification is served by some task.
- A module whose files are generated by a command gets a task too, saying what has to come out of it.
- Decide everything the implementation depends on. Use the status \`question\` only for a decision that is the user's to make.
- Return the whole plan and all slices, also when only a part of them changed.`
  ]);
}

export function planReviewPrompt(
  context: FeatureContext,
  documents: { plan: string | null; tasks: string | null }
): string {
  return join([
    idea(context),
    ...document("spec.md", context.spec),
    ...document("plan.md", documents.plan),
    ...document("tasks.md", documents.tasks),
    ...part("Modules of the project", modulesText(context.modules)),
    `Judge this plan before any code is written, independently of its author. Change nothing. The documents are above; they are not in the checkout.

- Look for what would make the implementation fail or miss the specification: a criterion that nothing delivers, a contract without a shape or a provider, a missing migration, a path or pattern that does not match the repository, work the specification does not ask for.
- Look at the slices: each must work end to end and be small enough to review at once.
- Put every problem into \`findings\`, \`blocking\` only when the plan must not be carried out with it. Say what to change.
- Leave \`criteria\` empty: nothing is built yet.`
  ]);
}
