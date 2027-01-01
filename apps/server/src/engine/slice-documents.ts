import type { Result } from "@szumworks/shared/lib/service-error";
import type { RunEvidence } from "@szumworks/shared/schemas/run";
import { RunStepKind } from "@szumworks/shared/types/flow";
import { StepStatus } from "@szumworks/shared/types/project";
import { DecisionKind, FindingSeverity, RunStepStatus } from "@szumworks/shared/types/run";
import { TaskState } from "@szumworks/shared/types/task";
import { isVerdictStep } from "@szumworks/shared/utils/flow";
import type { TaskRepository } from "#board/repository";
import type { RunRepository, RunRow, StepRow } from "#engine/repository";
import { commitFiles, type Worktree } from "#engine/worktree";
import { DocumentName, renderReview, SPECS_FOLDER, withCriteriaMet, withHeader, withTasksDone } from "#specs/documents";
import type { SpecRepository } from "#specs/repository";

const CRITERION_ID = /^(AC\d+):\s*(.*)$/s;

/** Brings the documents of a feature into the pull requests of its slices. */
export function createSliceDocuments({
  runs,
  specs,
  tasks
}: {
  runs: RunRepository;
  specs: SpecRepository;
  tasks: TaskRepository;
}) {
  /** Nothing of a task kept on this computer goes to the repository but the change itself. */
  function folderOf({ task }: RunRow): string | null {
    const feature = task.parentId && !task.localOnly ? specs.find(task.parentId) : null;
    return feature ? `${SPECS_FOLDER}/${feature.slug}` : null;
  }

  async function readFile(tree: Worktree, commit: string, file: string): Promise<string | null> {
    const [error, content] = await tree.git(["show", `${commit}:${file}`]);
    return error ? null : `${content.trimEnd()}\n`;
  }

  return {
    /**
     * What the run has shown, written on top of the approved change. Made only from what is saved, so publishing
     * again makes the same commit content.
     */
    async conclude(
      run: RunRow,
      tree: Worktree,
      { evidence, history }: { evidence: ReadonlyArray<RunEvidence>; history: ReadonlyArray<StepRow> }
    ): Promise<Result<string>> {
      const folder = folderOf(run);
      const { parentId } = run.task;
      if (!(folder && parentId)) return [null, run.headCommit];
      const slices = tasks.slices(parentId);
      const slice = slices.find((item) => item.id === run.taskId);
      const isLast = slices.every((item) => item.id === run.taskId || item.state === TaskState.DONE);
      const feature = tasks.find(parentId);
      /** Fixes that changed nothing start a round without a verdict, so the last one given still holds. */
      const verdicts = history.filter((step) => isVerdictStep(run.flow, step.kind) && step.result);
      const round = verdicts.at(-1)?.round;
      const judged = verdicts.filter((step) => step.round === round).flatMap((step) => step.result?.criteria ?? []);
      const criteria = run.task.criteria.flatMap((criterion, index) => {
        const [, id, text = ""] = CRITERION_ID.exec(criterion) ?? [];
        const proofs = evidence.filter((item) => item.isValid && item.criterion === index + 1);
        const shown = proofs.map((item) => `${item.kind}: ${item.ref}${item.name ? ` (${item.name})` : ""}`);
        const isRefused = judged.some((item) => item.criterion === index + 1 && !item.met);
        const status = isRefused ? ("not met" as const) : proofs.length > 0 ? ("met" as const) : ("unproven" as const);
        return id ? [{ evidence: [...new Set(shown)], id, status, text }] : [];
      });
      const proven = new Set(criteria.filter((item) => item.status === "met").map((item) => item.id));
      const done = new Set(run.task.parts.flatMap((part) => part.taskIds));
      const approved = runs.decisions(run.id).findLast((item) => item.kind === DecisionKind.APPROVE);
      const gate = history.findLast(
        (step) => step.kind === RunStepKind.GATE && step.status === RunStepStatus.PASSED
      )?.gate;
      const notes = runs.notes(run.id).filter((note) => note.round === round);
      function textsOf(isBlocking: boolean): Array<string> {
        const wanted = notes.filter((note) => (note.severity === FindingSeverity.BLOCKING) === isBlocking);
        return [...new Set(wanted.map((note) => note.text))];
      }

      const edits: Record<string, (text: string) => string> = {
        [DocumentName.PLAN]: (text) => withHeader(text, "Status", isLast ? "done" : "in-progress"),
        [DocumentName.SPEC]: (text) =>
          withHeader(withCriteriaMet(text, proven), "Status", isLast ? "done" : "in-progress"),
        [DocumentName.TASKS]: (text) => withTasksDone(text, done)
      };
      const files: Array<{ path: string; content: string }> = [];
      for (const [name, edit] of Object.entries(edits)) {
        const path = `${folder}/${name}`;
        const text = await readFile(tree, run.headCommit, path);
        if (text !== null) files.push({ content: edit(text), path });
      }
      const review = renderReview({
        blockers: textsOf(true),
        branch: run.branch,
        criteria,
        date: (approved?.at ?? "").slice(0, 10),
        notes: textsOf(false),
        slice: { number: slice?.position ?? 1, title: run.task.title, total: slices.length },
        tests: (gate ?? []).map((item) => ({
          command: item.command,
          passed: item.status === StepStatus.PASSED,
          project: item.module ?? "."
        })),
        title: feature?.title ?? run.task.title
      });
      files.push({ content: review, path: `${folder}/${DocumentName.REVIEW}` });
      return commitFiles(tree, { files, message: `specs: ${run.branch}`, start: run.headCommit });
    },
    folderOf,

    /** The documents the run works from. What an earlier slice has merged is not written over. */
    async write(run: RunRow, tree: Worktree): Promise<Result<string>> {
      const folder = folderOf(run);
      if (!(folder && run.task.parentId)) return [null, run.headCommit];
      const files: Array<{ path: string; content: string }> = [];
      for (const { content, name } of specs.latest(run.task.parentId)) {
        const path = `${folder}/${name}`;
        if ((await readFile(tree, run.headCommit, path)) !== null) continue;
        files.push({ content: name === DocumentName.SPEC ? withHeader(content, "Branch", run.branch) : content, path });
      }
      return commitFiles(tree, { files, message: `specs: ${run.branch}`, start: run.headCommit });
    }
  };
}
