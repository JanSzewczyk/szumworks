import { BOARD_LINES, BOARD_PRIORITIES, BOARD_STATES } from "@szumworks/shared/constants/board";
import type { Project } from "@szumworks/shared/schemas/project";
import type { Task } from "@szumworks/shared/schemas/task";
import { criteriaFrom } from "@szumworks/shared/utils/task-criteria";

/** What a card and a task have in common, written the way the board shows it. */
export type CardValues = {
  title: string;
  description: string;
  /** One per line. */
  criteria: string;
  state: string;
  priority: string;
  line: string;
  project: string;
  /** Module names joined by a comma; empty means the whole project. */
  modules: string;
};

export type CardField = keyof CardValues;

/** `null` where the board has not been given a value yet. */
export type CardSnapshot = { [Field in CardField]: string | null };

const CARD_FIELDS: ReadonlyArray<CardField> = [
  "title",
  "description",
  "criteria",
  "state",
  "priority",
  "line",
  "project",
  "modules"
];

const HEADING = "## Kryteria akceptacji";
const MARKER = /<!--\s*szumworks:([\w-]+)\s*-->/;

function normalize(text: string): string {
  return text.replaceAll("\r\n", "\n").trim();
}

/** The card of a task, as it should look on the board. */
export function valuesOf(task: Task, project: Project): CardValues {
  const names = task.modulePaths.flatMap((path) =>
    project.modules.filter((module) => module.path === path).map((module) => module.name)
  );
  return {
    criteria: task.criteria.join("\n"),
    description: normalize(task.description),
    line: BOARD_LINES[task.line],
    modules: names.join(", "),
    priority: BOARD_PRIORITIES[task.priority],
    project: project.name,
    state: BOARD_STATES[task.state],
    title: task.title
  };
}

/** The text under a card: the goal, the criteria as a check list, and the task it belongs to. */
export function bodyOf(description: string, criteria: string, taskId: string): string {
  const list = criteria
    .split("\n")
    .filter(Boolean)
    .map((criterion) => `- [ ] ${criterion}`);
  return [description, ...(list.length > 0 ? [`${HEADING}\n${list.join("\n")}`] : []), `<!-- szumworks:${taskId} -->`]
    .filter(Boolean)
    .join("\n\n");
}

export type Body = {
  description: string;
  /** `null` when the text has no criteria section, which says nothing about them. */
  criteria: string | null;
  taskId: string | null;
};

export function parseBody(body: string): Body {
  const text = normalize(body.replace(new RegExp(MARKER, "g"), ""));
  const taskId = MARKER.exec(body)?.[1] ?? null;
  const at = text.lastIndexOf(HEADING);
  if (at < 0) return { criteria: null, description: text, taskId };
  return {
    criteria: criteriaFrom(text.slice(at + HEADING.length)).join("\n"),
    description: normalize(text.slice(0, at)),
    taskId
  };
}

export type Merge = {
  /** Fields to write to the card. */
  push: Array<CardField>;
  /** Fields the card changed, which the task takes over. */
  pull: Partial<CardValues>;
  /** Fields changed on both sides, where the card won. */
  conflicts: Array<CardField>;
  /** Fields both sides changed to the same value. */
  agreed: Partial<CardValues>;
};

/** Compares both sides with what they last agreed on; the side that moved wins, GitHub when both did. */
export function merge(base: CardSnapshot, local: CardValues, remote: CardSnapshot): Merge {
  const result: Merge = { agreed: {}, conflicts: [], pull: {}, push: [] };
  for (const field of CARD_FIELDS) {
    const theirs = remote[field];
    const ours = local[field];
    /** An empty column or option on the board is not a value a task can take. */
    if (theirs === null || theirs === base[field]) {
      if (ours !== theirs) result.push.push(field);
      else if (base[field] !== ours) result.agreed[field] = ours;
    } else if (theirs === ours) {
      result.agreed[field] = ours;
    } else {
      result.pull[field] = theirs;
      if (ours !== base[field] && base[field] !== null) result.conflicts.push(field);
    }
  }
  return result;
}
