import { RunStepKind } from "@szumworks/shared/flow";
import type { CommonNote, MemberStatistics } from "@szumworks/shared/statistics";
import { type Fact, type Facts, isSettled } from "#statistics/facts";
import { countedRuns, notesFor, resultsOf } from "#statistics/measures";

const RECENT = 10;
const NOTES = 5;

/** Two remarks share at least this part of their words to be taken for the same one. */
const SIMILAR = 0.5;

const MIN_WORD = 4;

/** What a remark is about: its longer words without names of files, numbers and endings. */
function wordsOf(text: string): Set<string> {
  const words = text
    .toLowerCase()
    .replaceAll(/`[^`]*`|\S*[/.]\w+\S*/g, " ")
    .split(/[^\p{L}]+/u)
    .filter((word) => word.length >= MIN_WORD)
    .map((word) => word.slice(0, 6));
  return new Set(words);
}

function likeness(a: ReadonlySet<string>, b: ReadonlySet<string>): number {
  const common = [...a].filter((word) => b.has(word)).length;
  const all = new Set([...a, ...b]).size;
  return all === 0 ? 0 : common / all;
}

/**
 * Remarks that keep coming back. No model is asked: two remarks are one when enough of their words are the same, and
 * each joins the first group it is like, newest first, so the same notes always give the same groups.
 */
export function commonNotes(notes: ReadonlyArray<{ runId: string; text: string }>): Array<CommonNote> {
  const groups: Array<{ runs: Set<string>; text: string; words: Set<string> }> = [];
  for (const { runId, text } of notes.toReversed()) {
    const words = wordsOf(text);
    const known = groups.find((group) => group.text === text || likeness(group.words, words) >= SIMILAR);
    if (known) known.runs.add(runId);
    else groups.push({ runs: new Set([runId]), text, words });
  }
  return groups
    .sort((a, b) => b.runs.size - a.runs.size)
    .slice(0, NOTES)
    .map(({ runs, text }) => ({ runs: [...runs], text }));
}

const WRITES = new Set<RunStepKind>([RunStepKind.BUILD, RunStepKind.FIXES]);

/** A developer's notes are the ones it got, anyone else's the ones it made. */
function notesOf(fact: Fact, memberId: string): Array<{ runId: string; text: string }> {
  const own = fact.steps.filter((step) => step.memberId === memberId);
  const written = own.filter((step) => WRITES.has(step.kind));
  const ids = new Set(own.map((step) => step.id));
  return written.length > 0
    ? notesFor(fact, [...new Set(written.map((step) => step.modulePath))])
    : fact.notes.filter((note) => ids.has(note.stepId));
}

/** How one member has done, version by version. A run belongs to the version that worked on it last. */
export function memberStatisticsOf({ all }: Facts, memberId: string): MemberStatistics {
  const facts = all.filter((fact) => isSettled(fact) && fact.steps.some((step) => step.memberId === memberId));
  const versions = new Map<number, Array<Fact>>();
  for (const fact of facts) {
    const version = fact.steps.findLast((step) => step.memberId === memberId)?.memberVersion ?? 1;
    versions.set(version, [...(versions.get(version) ?? []), fact]);
  }
  return {
    recent: facts
      .slice(-RECENT)
      .reverse()
      .map(({ run }) => run.id),
    runs: countedRuns(facts),
    versions: [...versions]
      .sort(([a], [b]) => b - a)
      .map(([version, own]) => {
        const costs = own.map(({ steps }) =>
          steps.filter((step) => step.memberId === memberId).reduce((sum, step) => sum + step.costUsd, 0)
        );
        const runs = own.map(({ run }) => run.id);
        return {
          ...resultsOf(own),
          /** Of this member's own sessions, not of the whole run. */
          costUsd: { runs, value: costs.reduce((sum, cost) => sum + cost, 0) / own.length },
          notes: commonNotes(own.flatMap((fact) => notesOf(fact, memberId))),
          runs,
          version
        };
      })
  };
}
