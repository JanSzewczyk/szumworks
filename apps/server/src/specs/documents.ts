import type { Module } from "#specs/plan-check";

/**
 * The documents of a feature in the format of the `sdd` plugin (2.13), and the only place that knows it: everything
 * else works with the values below. The headings are English because the plugin reads them; the content is in the
 * language of the app.
 */
export const DocumentName = {
  PLAN: "plan.md",
  REVIEW: "review.md",
  SPEC: "spec.md",
  TASKS: "tasks.md"
} as const;

export const SPECS_FOLDER = "specs";

export type Criterion = { id: string; text: string };

export type SpecContent = {
  summary: string;
  stories: ReadonlyArray<string>;
  requirements: ReadonlyArray<string>;
  criteria: ReadonlyArray<Criterion & { verifiedBy: string }>;
  edgeCases: ReadonlyArray<string>;
  nonGoals: ReadonlyArray<string>;
  decisions: ReadonlyArray<string>;
  dependencies: ReadonlyArray<string>;
  openQuestions: ReadonlyArray<string>;
};

export type PlanContent = {
  approach: string;
  contracts: string;
  changes: ReadonlyArray<{ modulePath: string; path: string; isNew: boolean; why: string }>;
  risks: ReadonlyArray<string>;
};

type SliceTask = {
  title: string;
  /** Path of the module, or whatever the document says when there is none like it. */
  module: string;
  acceptance: ReadonlyArray<string>;
  scope: ReadonlyArray<string>;
  files: ReadonlyArray<string>;
  uses: ReadonlyArray<string>;
  provides: ReadonlyArray<string>;
};

export type Slice = {
  title: string;
  goal: string;
  /** Numbers of the slices that come before, from 1. */
  dependsOn: ReadonlyArray<number>;
  tasks: ReadonlyArray<SliceTask>;
};

export type ResearchContent = {
  facts: ReadonlyArray<string>;
  files: ReadonlyArray<string>;
  patterns: ReadonlyArray<string>;
  risks: ReadonlyArray<string>;
  openQuestions: ReadonlyArray<string>;
};

export type ParsedTask = SliceTask & { id: string; dependsOn: ReadonlyArray<string>; status: string };
export type ParsedSlice = Omit<Slice, "tasks"> & { number: number; tasks: ReadonlyArray<ParsedTask> };

const MAX_SLUG = 50;
const MAX_EPIC = 8;

/** A comment would hide text from the user that the agents still read, so nobody's text can open one. */
function uncommented(text: string): string {
  return text.replaceAll("<!--", "< !--");
}

/** One line of a list. A line break in it would end the item. */
function line(text: string): string {
  return uncommented(text).replace(/\s+/g, " ").trim();
}

/** Free text. Its headings go below the document's own, or they would end the section they are in. */
function block(text: string): string {
  return uncommented(text)
    .replace(/^#{1,3}(?=\s)/gm, "####")
    .trim();
}

function list(items: ReadonlyArray<string>): string {
  return items.map((item) => `- ${line(item)}`).join("\n") || "- none";
}

function section(title: string, body: string): string {
  return `## ${title}\n\n${body || "none"}`;
}

function joined(parts: ReadonlyArray<string>): string {
  return `${parts.join("\n\n")}\n`;
}

export function slugOf(title: string): string {
  const plain = title
    .toLowerCase()
    .replaceAll("ł", "l")
    .normalize("NFD")
    .replace(/[^a-z0-9]+/g, (match) => (/^[\u0300-\u036f]+$/.test(match) ? "" : "-"))
    .replace(/^-+|-+$/g, "");
  return plain.slice(0, MAX_SLUG).replace(/-+$/, "") || "feature";
}

/** Two to eight capitals, as the plugin asks. */
function epicOf(slug: string): string {
  const letters = slug.replace(/[^a-z]/g, "").toUpperCase();
  return letters.slice(0, MAX_EPIC).padEnd(2, "X");
}

export function renderSpec(
  spec: SpecContent,
  { branch, created, title }: { title: string; branch: string; created: string }
): string {
  return joined([
    `# Feature: ${line(title)}`,
    [
      `**Branch:** ${branch}`,
      "**Status:** draft",
      "**Type:** feat",
      `**Size:** ${spec.criteria.length > 6 ? "L" : spec.criteria.length > 3 ? "M" : "S"}`,
      `**Created:** ${created}`
    ].join("\n"),
    "---",
    section("Summary (business)", block(spec.summary)),
    section("User stories", list(spec.stories)),
    section("Functional requirements", list(spec.requirements)),
    section(
      "Acceptance criteria",
      spec.criteria
        .map(
          ({ id, text, verifiedBy }) =>
            `- [ ] ${id}: ${line(text)}${verifiedBy ? ` — verified by ${line(verifiedBy)}` : ""}`
        )
        .join("\n")
    ),
    section("Edge cases", list(spec.edgeCases)),
    section("Non-goals (out of scope)", list(spec.nonGoals)),
    section("Decisions", spec.decisions.map((item, index) => `- D${index + 1}: ${line(item)}`).join("\n") || "- none"),
    section("Open questions", list(spec.openQuestions)),
    section("Dependencies & prerequisites", list(spec.dependencies))
  ]);
}

const CRITERION = /^- \[[ xX]\]\s*(AC\d+)\s*[:–·-]?\s*(.*)$/;

function sectionOf(text: string, title: string): Array<string> {
  const lines = text.split("\n");
  const start = lines.findIndex((item) => /^##\s/.test(item) && item.toLowerCase().includes(title.toLowerCase()));
  if (start === -1) return [];
  const length = lines.slice(start + 1).findIndex((item) => /^##\s/.test(item));
  return lines.slice(start + 1, length === -1 ? undefined : start + 1 + length);
}

/** The criteria in the order of the document, each with what it is called in every other one. */
export function criteriaOf(spec: string): Array<Criterion> {
  return sectionOf(spec, "Acceptance criteria").flatMap((item) => {
    const [, id, text = ""] = CRITERION.exec(item) ?? [];
    return id ? [{ id, text: text.replace(/\s+—\s+verified by\s.*$/, "").trim() }] : [];
  });
}

/** What a document leaves for the user to decide. */
export function openQuestionsOf(document: string): Array<string> {
  return sectionOf(document, "Open questions")
    .filter((item) => /^- /.test(item))
    .map((item) => item.slice(2).trim())
    .filter((item) => item && item !== "none");
}

/** Adds what the user answered during the research to the decisions of the specification. */
export function withDecisions(spec: string, decisions: ReadonlyArray<{ question: string; answer: string }>): string {
  if (decisions.length === 0) return spec;
  const known = sectionOf(spec, "Decisions").filter((item) => /^- D\d+:/.test(item));
  const added = decisions.map(
    ({ answer, question }, index) =>
      `- D${known.length + index + 1}: ${line(question)} ${line(answer)} (decided by the user)`
  );
  return spec
    .replace(/^## Decisions\n[\s\S]*?(?=^## )/m, () => `## Decisions\n\n${[...known, ...added].join("\n")}\n\n`)
    .replace(/^## Open questions\n[\s\S]*?(?=^## )/m, () => "## Open questions\n\n- none\n\n");
}

export function withHeader(document: string, name: "Branch" | "Status", value: string): string {
  return document.replace(new RegExp(`^\\*\\*${name}:\\*\\*.*$`, "m"), () => `**${name}:** ${value}`);
}

/** Ticks the criteria that have been met. A tick made earlier stays. */
export function withCriteriaMet(spec: string, ids: ReadonlySet<string>): string {
  return spec
    .split("\n")
    .map((item) => (ids.has(CRITERION.exec(item)?.[1] ?? "") ? item.replace("- [ ]", "- [x]") : item))
    .join("\n");
}

function nameOf(modulePath: string, modules: ReadonlyArray<Module>): string {
  const found = modules.find((module) => module.path === modulePath);
  const isUnique = modules.filter((module) => module.name === found?.name).length === 1;
  return found && isUnique ? found.name : modulePath;
}

/** `project:` in a document holds the name of a module, or its path. */
function pathOf(name: string, modules: ReadonlyArray<Module>): string {
  return modules.find((module) => module.path === name || module.name === name)?.path ?? name;
}

export function renderPlan(
  plan: PlanContent,
  { modules, slug, title }: { title: string; slug: string; modules: ReadonlyArray<Module> }
): string {
  const paths = [...new Set(plan.changes.map((change) => change.modulePath))];
  const changes = paths.map((modulePath) => {
    const files = plan.changes.filter((change) => change.modulePath === modulePath);
    const technology = modules.find((module) => module.path === modulePath)?.technology || "module";
    return [
      `### ${line(nameOf(modulePath, modules))} (${line(technology)} · ${line(modulePath)})`,
      files.map(({ isNew, path, why }) => `- \`${line(path)}\`${isNew ? " (new)" : ""} — ${line(why)}`).join("\n")
    ].join("\n\n");
  });
  return joined([
    `# Plan: ${line(title)}`,
    `**Spec:** \`${SPECS_FOLDER}/${slug}/${DocumentName.SPEC}\`\n**Status:** draft`,
    section("High-level approach", block(plan.approach)),
    section("Contracts", block(plan.contracts)),
    section("File-by-file change list", changes.join("\n\n")),
    section("Risks & mitigations", list(plan.risks)),
    section("Open questions", "- none")
  ]);
}

/** Tasks are numbered through the whole feature; in a slice each one comes after the one before it. */
export function renderTasks(
  slices: ReadonlyArray<Slice>,
  { modules, slug, title }: { title: string; slug: string; modules: ReadonlyArray<Module> }
): string {
  let last = 0;
  const numbered = slices.map((slice) => ({
    ...slice,
    tasks: slice.tasks.map((task) => ({ ...task, id: `T${++last}` }))
  }));
  const parts = numbered.flatMap((slice, index) => [
    `## Slice ${index + 1}: ${line(slice.title)}`,
    `**After:** ${slice.dependsOn.map((number) => `Slice ${number}`).join(", ") || "none"}`,
    block(slice.goal),
    ...slice.tasks.map((task, place) => {
      const before =
        place > 0 ? [slice.tasks[place - 1]?.id] : slice.dependsOn.map((item) => numbered[item - 1]?.tasks.at(-1)?.id);
      return [
        `### ${task.id}: ${line(task.title)}`,
        `project: ${line(nameOf(task.module, modules))}`,
        "status: draft",
        `depends_on: [${before.filter(Boolean).join(", ")}]`,
        `acceptance: ${task.acceptance.map(line).join(", ")}`,
        "scope:",
        ...task.scope.map((item) => `- ${line(item)}`),
        `files: ${task.files.map(line).join(", ")}`,
        ...(task.uses.length > 0 ? ["uses:", ...task.uses.map((item) => `- ${line(item)}`)] : []),
        ...(task.provides.length > 0 ? ["provides:", ...task.provides.map((item) => `- ${line(item)}`)] : [])
      ].join("\n");
    })
  ]);
  return joined([
    `# Tasks: ${line(title)}`,
    [
      `**Spec:** \`${SPECS_FOLDER}/${slug}/${DocumentName.SPEC}\`  **Plan:** \`${SPECS_FOLDER}/${slug}/${DocumentName.PLAN}\``,
      `**Epic:** ${epicOf(slug)}`
    ].join("\n"),
    `## Epic: ${line(title)}`,
    ...parts
  ]);
}

function items(value: string): Array<string> {
  return value
    .replace(/^\[|\]$/g, "")
    .split(",")
    .map((item) => item.trim())
    .filter((item) => item && !/^(none|—|-)$/i.test(item));
}

/** Reads the slices of `tasks.md`. Takes what it finds; whether it holds together is for the plan check. */
export function parseTasks(document: string, modules: ReadonlyArray<Module>): Array<ParsedSlice> {
  return document
    .split(/^(?=## )/m)
    .flatMap((part) => {
      const [, number = "", title = ""] = /^## Slice (\d+):\s*(.*)$/m.exec(part) ?? [];
      return number ? [{ number: Number(number), part, title }] : [];
    })
    .map(({ number, part, title }) => {
      const [head = "", ...bodies] = part.split(/^(?=### T\d+:)/m);
      const after = /^\*\*After:\*\*(.*)$/m.exec(head)?.[1] ?? "";
      return {
        dependsOn: [...after.matchAll(/Slice (\d+)/g)].map((match) => Number(match[1])),
        goal: head
          .replace(/^## .*$/m, "")
          .replace(/^\*\*After:\*\*.*$/m, "")
          .trim(),
        number,
        tasks: bodies.map((body) => parseTask(body, modules)),
        title
      };
    });
}

function parseTask(body: string, modules: ReadonlyArray<Module>): ParsedTask {
  const [, id = "", title = ""] = /^### (T\d+):\s*(.*)$/m.exec(body) ?? [];
  const values = new Map<string, string>();
  const lists = new Map<string, Array<string>>();
  let key = "";
  for (const row of body.split("\n").slice(1)) {
    const named = /^([a-z_]+):\s*(.*)$/.exec(row);
    if (named) {
      key = named[1] ?? "";
      values.set(key, (named[2] ?? "").trim());
    } else if (/^- /.test(row)) {
      lists.set(key, [...(lists.get(key) ?? []), row.slice(2).trim()]);
    }
  }
  return {
    acceptance: items(values.get("acceptance") ?? ""),
    dependsOn: items(values.get("depends_on") ?? ""),
    files: items(values.get("files") ?? ""),
    id,
    module: pathOf(values.get("project") ?? "", modules),
    provides: lists.get("provides") ?? [],
    scope: lists.get("scope") ?? [],
    status: values.get("status") ?? "",
    title,
    uses: lists.get("uses") ?? []
  };
}

/** Marks tasks as done once the slice they belong to is published. */
export function withTasksDone(document: string, ids: ReadonlySet<string>): string {
  return document
    .split(/^(?=##)/m)
    .map((part) =>
      ids.has(/^### (T\d+):/.exec(part)?.[1] ?? "") ? part.replace(/^status:.*$/m, "status: done") : part
    )
    .join("");
}

/** What the developer of a module needs to know from its tasks. */
export function briefOf(tasks: ReadonlyArray<ParsedTask>): string {
  return tasks
    .map((task) =>
      [
        `${task.id}: ${task.title}`,
        ...task.scope.map((item) => `- ${item}`),
        ...(task.files.length > 0 ? [`- Files: ${task.files.join(", ")}`] : []),
        ...task.uses.map((item) => `- Uses: ${item}`),
        ...task.provides.map((item) => `- Provides: ${item}`)
      ].join("\n")
    )
    .join("\n\n");
}

export function renderResearch(
  research: ResearchContent,
  { agent, brief, commit, date }: { agent: string; brief: string; commit: string; date: string }
): string {
  return joined([
    `<!-- ${line(agent)} · ${date} · ${commit.slice(0, 7)} · brief: ${line(brief)} -->`,
    section("Facts", list(research.facts)),
    section("Files", list(research.files)),
    section("Patterns to follow", list(research.patterns)),
    section("Risks", list(research.risks)),
    section("Open questions", list(research.openQuestions))
  ]);
}

export type ReviewContent = {
  title: string;
  branch: string;
  date: string;
  /** Which part of the feature it is about. */
  slice: { number: number; total: number; title: string };
  criteria: ReadonlyArray<Criterion & { status: "met" | "not met" | "unproven"; evidence: ReadonlyArray<string> }>;
  tests: ReadonlyArray<{ project: string; command: string; passed: boolean }>;
  /** What was still to be fixed when the user approved the change. */
  blockers: ReadonlyArray<string>;
  notes: ReadonlyArray<string>;
};

export function renderReview(review: ReviewContent): string {
  const met = review.criteria.filter((item) => item.status === "met").length;
  const isReady = met === review.criteria.length && review.blockers.length === 0;
  const rows = review.criteria.map(
    ({ evidence, id, status }) =>
      `| ${id} | ${status} | ${evidence.map(line).join("; ").replaceAll("|", "\\|") || "—"} |`
  );
  return joined([
    `# Review: ${line(review.title)}`,
    `**Branch:** ${review.branch}\n**Date:** ${review.date}\n**Verdict:** ${isReady ? "READY" : "NOT READY"}`,
    `Slice ${review.slice.number} of ${review.slice.total}: ${line(review.slice.title)}`,
    section(
      "Spec compliance (spec-verifier)",
      `${met}/${review.criteria.length} AC met\n\n| AC | Status | Evidence |\n|---|---|---|\n${rows.join("\n")}`
    ),
    section(
      "Tests",
      review.tests
        .map(({ command, passed, project }) => `- ${line(project)}: \`${line(command)}\` — ${passed ? "pass" : "fail"}`)
        .join("\n")
    ),
    section("Blockers", list(review.blockers)),
    section("Follow-ups", list(review.notes))
  ]);
}
