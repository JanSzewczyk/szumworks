import { existsSync } from "node:fs";
import path from "node:path";
import type { AgentResult, Proof, RunEvidence } from "@szumworks/shared/schemas/run";
import { RunStepKind } from "@szumworks/shared/types/flow";
import { EvidenceKind, RunStepStatus } from "@szumworks/shared/types/run";
import { isTestFile } from "#engine/access";
import type { EvidenceRow, RunRepository, StepRow } from "#engine/repository";
import type { Worktree } from "#engine/worktree";

const MAX_TEXT = 2000;

/** Reading or printing something says what is written, not what the change does. */
const ONLY_READS = /^(:|cat|cd|echo|find|git|grep|head|ls|printf|pwd|rg|sed|tail|true|wc)$/;

function isReading(command: string): boolean {
  return command
    .split(/&&|\|\||[;|\n]/)
    .map((part) => part.trim().split(/\s+/)[0] ?? "")
    .filter(Boolean)
    .every((program) => ONLY_READS.test(program));
}

const QUOTED = /'[^']*'|"(?:\\.|[^"\\])*"/g;

/** After a pipe, a `;`, an `||` or in the background, a command that failed still ends without an error. */
function hidesFailure(command: string): boolean {
  const bare = command
    .trim()
    .replaceAll(QUOTED, "")
    .replaceAll(/\d?>&\d|&>|&&/g, "");
  return /[|;&\n]/.test(bare);
}

function plain(command: string): string {
  return command.replace(/\s+/g, " ").trim();
}

/** Where the pictures a run took are kept, outside the repository. */
export function screenFile(transcriptsDir: string, runId: string, screen: string): string {
  return path.join(transcriptsDir, runId, "screens", `${screen}.png`);
}

/**
 * Looks for what an agent offered as proof. A test has to be in a test file of the change with the title it was given, a command
 * has to have run in this step without an error, and a picture has to be one the server took in it.
 */
export async function collectEvidence({
  clean,
  commit,
  criteria,
  result,
  runs,
  step,
  transcriptsDir,
  tree
}: {
  /** Makes a text look the way it does in the run's log. */
  clean(text: string): string;
  commit: string;
  /** How many criteria the task has. */
  criteria: number;
  result: AgentResult;
  runs: RunRepository;
  step: StepRow;
  transcriptsDir: string;
  tree: Worktree;
}): Promise<void> {
  const commands = runs.commandsOf(step.id);

  async function check({ kind, name, ref }: Proof): Promise<{ isVerified: boolean; text: string }> {
    if (kind === EvidenceKind.TEST) {
      const file = path.posix.normalize(clean(ref)).replace(/^\.\//, "");
      const [error, content] = await tree.git(["show", `${commit}:${file}`]);
      return {
        isVerified: !error && isTestFile(file) && name.trim() !== "" && content.includes(name.trim()),
        text: ""
      };
    }
    if (kind === EvidenceKind.COMMAND) {
      const found = commands.findLast((event) => plain(event.command ?? "") === plain(clean(ref)));
      /** Judged as it ran: the agent writes it on one line and may leave something out. */
      const ran = found?.command ?? "";
      const isVerified = found !== undefined && found.text.trim() !== "" && !isReading(ran) && !hidesFailure(ran);
      return { isVerified, text: found?.text.slice(-MAX_TEXT) ?? "" };
    }
    const isOwn = new RegExp(`^${step.position}-\\d+$`).test(ref);
    return { isVerified: isOwn && existsSync(screenFile(transcriptsDir, step.runId, ref)), text: "" };
  }

  const offered = result.criteria.filter((item) => item.met && item.criterion >= 1 && item.criterion <= criteria);
  const rows = await Promise.all(
    offered.flatMap(({ criterion, proofs }) =>
      proofs.map(async (proof) => ({
        ...proof,
        ...(await check(proof)),
        commit,
        criterion,
        runId: step.runId,
        stepId: step.id
      }))
    )
  );
  runs.addEvidence(rows);
}

/**
 * The evidence as it stands now. A picture or an output shows the commit it was made on and nothing later. A test
 * goes on proving as long as nobody changes it and the gate, which runs it, is green on the last commit.
 */
export function evidenceNow(
  rows: ReadonlyArray<EvidenceRow>,
  { headCommit, steps }: { headCommit: string; steps: ReadonlyArray<StepRow> }
): Array<RunEvidence> {
  const gate = steps.findLast((step) => step.kind === RunStepKind.GATE);
  const isGreen = gate?.status === RunStepStatus.PASSED && gate.endCommit === headCommit;

  function isCurrent(row: EvidenceRow): boolean {
    if (row.kind !== EvidenceKind.TEST) return row.commit === headCommit;
    const position = steps.find((step) => step.id === row.stepId)?.position ?? 0;
    const later = steps.filter((step) => step.position > position).flatMap((step) => step.changedFiles);
    return isGreen && !later.includes(path.posix.normalize(row.ref));
  }

  return rows.map((row) => ({
    criterion: row.criterion,
    id: row.id,
    isValid: row.isVerified && isCurrent(row),
    kind: row.kind,
    name: row.name,
    ref: row.ref,
    stepId: row.stepId,
    text: row.text
  }));
}
