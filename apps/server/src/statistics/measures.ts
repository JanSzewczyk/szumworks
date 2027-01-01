import { STOPPED_BY_USER } from "@szumworks/shared/constants/statistics";
import type {
  Attention,
  ConfigStep,
  CountedRun,
  FlowCost,
  Mean,
  MemberFixes,
  Quality,
  Results,
  ReviewerTrust,
  Share,
  Statistics,
  StatisticsFilter,
  Stop
} from "@szumworks/shared/schemas/statistics";
import { RunFlow, RunStepKind } from "@szumworks/shared/types/flow";
import { CiState, DecisionKind, RunStatus, RunStepStatus } from "@szumworks/shared/types/run";
import { TaskKind } from "@szumworks/shared/types/task";
import { configChanges } from "@szumworks/shared/utils/config-change";
import { ownerOf } from "#engine/worktree";
import {
  changeDecisions,
  classOf,
  type Fact,
  type Facts,
  isApproved,
  isAutomatic,
  isChange,
  isSettled,
  isWithoutFixes,
  roundsOf,
  VERDICTS,
  wasShown,
  workMs
} from "#statistics/facts";

const DAY_MS = 24 * 60 * 60_000;

/** Each measure is defined once, here. Everything takes its runs along, so a number can be looked into. */

function idsOf(facts: ReadonlyArray<Fact>): Array<string> {
  return facts.map(({ run }) => run.id);
}

function share(facts: ReadonlyArray<Fact>, isHit: (fact: Fact) => boolean): Share {
  return { hits: idsOf(facts.filter(isHit)), runs: idsOf(facts) };
}

/** `per` is what the sum is divided by when that is not the number of runs. */
function mean(facts: ReadonlyArray<Fact>, valueOf: (fact: Fact) => number, per = facts.length): Mean {
  const sum = facts.reduce((total, fact) => total + valueOf(fact), 0);
  return { runs: idsOf(facts), value: per === 0 ? null : sum / per };
}

function groupsOf<T>(items: ReadonlyArray<T>, keyOf: (item: T) => string): Array<[T, ...Array<T>]> {
  const groups = new Map<string, [T, ...Array<T>]>();
  for (const item of items) {
    const group = groups.get(keyOf(item));
    if (group) group.push(item);
    else groups.set(keyOf(item), [item]);
  }
  return [...groups.values()];
}

/**
 * Changes approved without fixes, out of the ones the user got to see and that have come to an end. A change of which
 * it is not known yet whether someone edited its pull request is left out.
 */
function withoutFixes(facts: ReadonlyArray<Fact>): Share {
  const ended = new Set<RunStatus>([RunStatus.CLOSED, RunStatus.DISCARDED, RunStatus.MERGED]);
  const shown = facts.filter(
    (fact) =>
      isChange(fact) &&
      !isAutomatic(fact) &&
      ended.has(fact.run.status) &&
      wasShown(fact) &&
      isWithoutFixes(fact) !== null
  );
  return share(shown, (fact) => isWithoutFixes(fact) === true);
}

export function resultsOf(facts: ReadonlyArray<Fact>): Results {
  const changes = facts.filter(isChange);
  return {
    approved: share(changes, isApproved),
    costUsd: mean(facts, (fact) => fact.costUsd),
    rounds: mean(changes, (fact) => roundsOf(fact.steps)),
    withoutFixes: withoutFixes(facts)
  };
}

/** Members who wrote the change, with the modules each of them wrote. `null` is the whole project. */
function developersOf({ steps }: Fact): Array<{
  memberId: string;
  model: string | null;
  modulePaths: Array<string | null>;
  name: string;
}> {
  const built = steps.filter(
    (step) => (step.kind === RunStepKind.BUILD || step.kind === RunStepKind.FIXES) && step.memberId !== null
  );
  return groupsOf(built, (step) => `${step.memberId}:${step.model}`).map((own) => ({
    memberId: own[0].memberId ?? "",
    model: own[0].model,
    modulePaths: [...new Set(own.map((step) => step.modulePath))],
    name: own[0].memberName ?? ""
  }));
}

/** A note names a file, so it is about whoever works in its module; one without a file is about everyone. */
export function notesFor(fact: Fact, modulePaths: ReadonlyArray<string | null>): Fact["notes"] {
  return fact.notes.filter(({ file }) => {
    const owner = file === null ? null : ownerOf(file, fact.run.modulePaths);
    return owner === null || modulePaths.includes(null) || modulePaths.includes(owner);
  });
}

function roundsFor(fact: Fact, memberId: string, model: string | null): number {
  return roundsOf(fact.steps.filter((step) => step.memberId === memberId && step.model === model));
}

function fixesOf(facts: ReadonlyArray<Fact>): Array<MemberFixes> {
  const work = facts.filter(isChange).flatMap((fact) => developersOf(fact).map((who) => ({ fact, who })));
  return groupsOf(work, ({ who }) => `${who.memberId}:${who.model}`)
    .map((group) => {
      const { memberId, model } = group[0].who;
      const own = new Map(group.map(({ fact, who }) => [fact.run.id, who.modulePaths]));
      const changes = group.map(({ fact }) => fact);
      return {
        fixed: share(changes, (fact) => roundsFor(fact, memberId, model) > 0),
        memberId,
        model,
        name: group.at(-1)?.who.name ?? "",
        notes: mean(changes, (fact) => notesFor(fact, own.get(fact.run.id) ?? []).length),
        rounds: mean(changes, (fact) => roundsFor(fact, memberId, model))
      };
    })
    .sort((a, b) => (b.rounds.value ?? 0) - (a.rounds.value ?? 0));
}

/**
 * What one approved change costs, with the runs that led to nothing. The slices of a feature belong to it: its plan
 * was made for them, so their changes are divided by together, and they are not counted among other changes again.
 */
function flowsOf(facts: ReadonlyArray<Fact>): Array<FlowCost> {
  function flowOf({ run }: Fact): RunFlow {
    return run.task.kind === TaskKind.SLICE ? RunFlow.FEATURE : run.flow;
  }
  const counted = facts.filter((fact) => isChange(fact) || fact.run.flow === RunFlow.FEATURE);
  return groupsOf(counted, flowOf)
    .map((group) => {
      const changes = group.filter(isChange);
      const approved = changes.filter(isApproved).length;
      return {
        approved: share(changes, isApproved),
        costUsd: mean(group, (fact) => fact.costUsd, approved),
        durationMs: mean(group, workMs, approved),
        flow: flowOf(group[0])
      };
    })
    .sort((a, b) => b.approved.runs.length - a.approved.runs.length);
}

function stopsOf(facts: ReadonlyArray<Fact>): Array<Stop> {
  const stops = facts.flatMap(({ run, steps }) => {
    const failed = steps.flatMap(({ failure, kind, status }) =>
      failure && status === RunStepStatus.FAILED ? [{ kind, reason: failure.code, runId: run.id }] : []
    );
    const last = steps.at(-1);
    return run.status === RunStatus.STOPPED && last
      ? [...failed, { kind: last.kind, reason: STOPPED_BY_USER as typeof STOPPED_BY_USER, runId: run.id }]
      : failed;
  });
  return groupsOf(stops, ({ kind, reason }) => `${kind}:${reason}`)
    .map((group) => ({
      kind: group[0].kind,
      reason: group[0].reason,
      runs: [...new Set(group.map(({ runId }) => runId))]
    }))
    .sort((a, b) => b.runs.length - a.runs.length);
}

/** Runs that differ in nothing but the configuration: the same people would do them today. */
function lineageOf({ run }: Fact): string {
  return JSON.stringify([run.projectId, run.flow, run.modulePath, run.modulePaths, run.task.memberId ?? null]);
}

/**
 * Every change of configuration between two runs of the same kind, with the runs right before it and right after it.
 * The same change met in several modules is one row.
 */
function configsOf(facts: ReadonlyArray<Fact>, { configs }: Pick<Facts, "configs">): Array<ConfigStep> {
  const steps = groupsOf(facts, lineageOf).flatMap((lineage) => {
    const segments: Array<[Fact, ...Array<Fact>]> = [];
    for (const fact of lineage) {
      const segment = segments.at(-1);
      if (segment?.[0].run.configVersionId === fact.run.configVersionId) segment.push(fact);
      else segments.push([fact]);
    }
    return segments.slice(1).flatMap((after, index) => {
      const before = segments[index] ?? after;
      const old = configs.get(before[0].run.configVersionId)?.content;
      const current = configs.get(after[0].run.configVersionId)?.content;
      const changes = old && current ? configChanges(old, current) : [];
      return changes.length > 0 ? [{ after, before, changes }] : [];
    });
  });
  return groupsOf(steps, ({ after: [{ run }], changes }) => JSON.stringify([run.projectId, run.flow, changes]))
    .map((group) => {
      const [{ after, changes }] = group;
      const starts = group.map((item) => item.after[0].run.createdAt.getTime());
      return {
        after: resultsOf(group.flatMap((item) => item.after)),
        at: new Date(Math.min(...starts)).toISOString(),
        before: resultsOf(group.flatMap((item) => item.before)),
        changes,
        configVersionId: after[0].run.configVersionId,
        flow: after[0].run.flow,
        projectName: after[0].run.projectName
      };
    })
    .sort((a, b) => b.at.localeCompare(a.at));
}

const REJECTIONS = new Set<DecisionKind>([DecisionKind.SEND_BACK, DecisionKind.DISCARD]);

/** What the user made of a change a reviewer had let through: `null` when there was no such moment. */
function isOverruled(fact: Fact, memberId: string, model: string | null): boolean | null {
  const positions = new Map(fact.steps.map((step) => [step.id, step.position]));
  function isOwn(step: Fact["steps"][number]): boolean {
    return step.memberId === memberId && step.model === model;
  }
  const answers = changeDecisions(fact).flatMap((decision) => {
    const position = decision.stepId === null ? Number.POSITIVE_INFINITY : (positions.get(decision.stepId) ?? 0);
    const last = fact.steps.findLast(
      (step) => step.position <= position && VERDICTS.has(step.kind) && step.result && isOwn(step)
    );
    return last?.status === RunStepStatus.PASSED ? [REJECTIONS.has(decision.kind)] : [];
  });
  if (answers.length === 0) return null;
  /** Closing the pull request on GitHub is a no as well. */
  return answers.includes(true) || fact.run.status === RunStatus.CLOSED;
}

function reviewersOf(facts: ReadonlyArray<Fact>): Array<ReviewerTrust> {
  const shown = facts.filter((fact) => isChange(fact) && wasShown(fact));
  const reviews = shown.flatMap((fact) => {
    const steps = fact.steps.filter((step) => VERDICTS.has(step.kind) && step.memberId !== null);
    return groupsOf(steps, (step) => `${step.memberId}:${step.model}`).flatMap(([{ memberId, memberName, model }]) => {
      const answer = isOverruled(fact, memberId ?? "", model);
      return answer === null ? [] : [{ answer, fact, memberId: memberId ?? "", model, name: memberName ?? "" }];
    });
  });
  return groupsOf(reviews, ({ memberId, model }) => `${memberId}:${model}`)
    .map((group) => {
      const overruled = new Set(group.filter(({ answer }) => answer).map(({ fact }) => fact.run.id));
      return {
        memberId: group[0].memberId,
        model: group[0].model,
        name: group.at(-1)?.name ?? "",
        overruled: share(
          group.map(({ fact }) => fact),
          ({ run }) => overruled.has(run.id)
        )
      };
    })
    .sort((a, b) => b.overruled.runs.length - a.overruled.runs.length);
}

function byPlace(facts: ReadonlyArray<Fact>): Array<[Fact, ...Array<Fact>]> {
  return groupsOf(facts, (fact) => `${fact.run.projectId}:${classOf(fact)}`).sort(
    (a, b) => a[0].run.projectName.localeCompare(b[0].run.projectName) || classOf(a[0]).localeCompare(classOf(b[0]))
  );
}

function placeOf(group: [Fact, ...Array<Fact>]) {
  const { projectId, projectName } = group.at(-1)?.run ?? group[0].run;
  return { changeClass: classOf(group[0]), projectId, projectName };
}

/** The approvals of a feature's documents take attention too, so its run counts beside its slices. */
function attentionOf(facts: ReadonlyArray<Fact>): Array<Attention> {
  const decided = facts.filter((fact) =>
    fact.decisions.some((item) => item.kind !== DecisionKind.MERGE && !item.isAutomatic)
  );
  return byPlace(decided).map((group) => ({
    ...placeOf(group),
    reviewMs: mean(group, (fact) => fact.decisions.reduce((sum, { reviewMs }) => sum + reviewMs, 0)),
    waitingMs: mean(group, (fact) => fact.decisions.reduce((sum, { waitingMs }) => sum + waitingMs, 0)),
    withoutFixes: withoutFixes(group)
  }));
}

function qualityOf(facts: ReadonlyArray<Fact>): Array<Quality> {
  return byPlace(facts.filter((fact) => isChange(fact) && isApproved(fact))).map((group) => ({
    ...placeOf(group),
    bugs: share(group, ({ outcome }) => Boolean(outcome?.bugAt)),
    ciFailed: share(
      group.filter(({ outcome }) => outcome?.ci === CiState.FAILED || outcome?.ci === CiState.PASSED),
      ({ outcome }) => outcome?.ci === CiState.FAILED
    ),
    reverted: share(group, ({ outcome }) => Boolean(outcome?.revertedAt))
  }));
}

function matches({ run, steps }: Fact, filter: StatisticsFilter, now: Date): boolean {
  const { configVersionId, days, flow, line, memberId, model, modulePath, projectId } = filter;
  return (
    (projectId === undefined || run.projectId === projectId) &&
    (modulePath === undefined || run.modulePath === modulePath || run.modulePaths.includes(modulePath)) &&
    (line === undefined || run.task.line === line) &&
    (flow === undefined || run.flow === flow) &&
    (days === undefined || run.createdAt.getTime() >= now.getTime() - days * DAY_MS) &&
    (memberId === undefined || steps.some((step) => step.memberId === memberId)) &&
    (model === undefined || steps.some((step) => step.model === model)) &&
    (configVersionId === undefined ||
      run.configVersionId === configVersionId ||
      steps.some((step) => step.configVersionId === configVersionId))
  );
}

/** The latest name of each thing, by its id. */
function optionsOf(pairs: ReadonlyArray<readonly [string, string]>): Array<{ label: string; value: string }> {
  return [...new Map(pairs)].map(([value, label]) => ({ label, value })).sort((a, b) => a.label.localeCompare(b.label));
}

export function countedRuns(facts: ReadonlyArray<Fact>): Record<string, CountedRun> {
  return Object.fromEntries(
    facts.map(({ costUsd, run }) => [
      run.id,
      {
        costUsd,
        createdAt: run.createdAt.toISOString(),
        projectName: run.projectName,
        status: run.status,
        title: run.task.title
      }
    ])
  );
}

export function statisticsOf({ all, configs }: Facts, filter: StatisticsFilter, now: Date): Statistics {
  const settled = all.filter(isSettled);
  const facts = settled.filter((fact) => matches(fact, filter, now));
  const ofProject = settled.filter(({ run }) => filter.projectId === undefined || run.projectId === filter.projectId);
  const steps = ofProject.flatMap((fact) => fact.steps);
  const used = new Set(ofProject.map(({ run }) => run.configVersionId));
  return {
    attention: attentionOf(facts),
    configs: configsOf(facts, { configs }),
    fixes: fixesOf(facts),
    flows: flowsOf(facts),
    options: {
      configs: [...configs]
        .filter(([id]) => used.has(id))
        .sort(([, a], [, b]) => b.createdAt.getTime() - a.createdAt.getTime())
        .map(([value, { createdAt }]) => ({ label: createdAt.toISOString(), value })),
      members: optionsOf(
        steps.flatMap(({ memberId, memberName }) => (memberId === null ? [] : [[memberId, memberName ?? ""] as const]))
      ),
      models: optionsOf(steps.flatMap(({ model }) => (model === null ? [] : [[model, model] as const]))),
      modules: optionsOf(
        ofProject
          .flatMap(({ run }) => [...run.modulePaths, ...(run.modulePath === null ? [] : [run.modulePath])])
          .map((path) => [path, path] as const)
      ),
      projects: optionsOf(settled.map(({ run }) => [run.projectId, run.projectName] as const))
    },
    quality: qualityOf(facts),
    reviewers: reviewersOf(facts),
    runs: countedRuns(facts),
    stops: stopsOf(facts),
    total: facts.length
  };
}
