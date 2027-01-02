import type { FlowStep } from "@szumworks/shared/types/flow";
import { type RunStepKind, StepEach, StepGate } from "@szumworks/shared/types/flow";

/** Fixed sizes keep the layout a pure function: nothing has to be measured before it is placed. */
const STEP = { height: 60, width: 288 };
/** A step that stands next to others is narrower, so its text takes more lines. */
const ROW_STEP = { height: 92, width: 216 };
const ROW_GAP = 12;
const MARK_HEIGHT = 32;
const GAP = 44;
const FRAME_PADDING = 20;
const FRAME_HEAD = 36;
/** Between the column and what stands in the lane: room for a line with its label. */
const LANE_GAP = 128;
/** From a frame to the way back that passes it. */
const LANE_CLEARANCE = 60;
/** From the column to the way back in a flow without a repair step, and the room for its label. */
const TURN_GAP = 48;
const TURN_LABEL = 120;

/** Around the whole picture. */
export const GRAPH_PADDING = 24;

/** `modules`: repeated for each module. `verdicts`: all heard before anything goes back. `parallel`: at the same time. */
type GraphFrame = "modules" | "verdicts" | "parallel";

/** `stop`: a gate refused and there is nothing to go back to. `unchanged`: nothing to do, so the run ends early. */
type GraphMark = "start" | "end" | "stop" | "unchanged";

type Box = { x: number; y: number; width: number; height: number };

/**
 * `x` and `y` are the top left corner. The id of a step is its kind. The box of a mark is the room it has: a label is
 * centred in `start` and `end`, and begins at the left edge of `stop` and `unchanged`.
 */
export type GraphItem = Box & { id: string } & (
    | { type: "step"; step: FlowStep }
    | { type: "frame"; frame: GraphFrame }
    | { type: "mark"; mark: GraphMark }
  );

type LineEnds = {
  id: string;
  source: string;
  target: string;
  /** In the middle of the side, but `top` and `bottom` of a frame are at `columnX`. */
  sourceSide: "top" | "right" | "bottom";
  targetSide: "top" | "right" | "bottom" | "left";
};

/**
 * `forward`: what comes next. `exit`: the run ends early with nothing wrong. `return`: a gate said no, so the run goes
 * back, or to a `stop` mark.
 */
export type GraphLine = LineEnds &
  (
    | { kind: "forward" | "exit" }
    | {
        kind: "return";
        /** Where the line runs up. `null` for a straight one. */
        turnX: number | null;
        /** Ends at `turnX`, where it meets the way back of a later step that goes on to the same target. */
        isBranch: boolean;
      }
  );

/** Everything lies between 0 and the size. */
export type FlowGraphModel = {
  /** Frames come before the steps in them. */
  items: Array<GraphItem>;
  lines: Array<GraphLine>;
  width: number;
  height: number;
  /** The middle of the way forward. */
  columnX: number;
  /** The middle of the way to each step in the column and to the end, `null`. A step added there would push it down. */
  ways: Array<{ before: RunStepKind | null; y: number }>;
};

type Block = { frame: GraphFrame | null; group: ReadonlyArray<FlowStep> | undefined; steps: Array<FlowStep> };

/** Neighbouring steps that share a frame, every other step on its own. */
function blocksOf(steps: ReadonlyArray<FlowStep>, atOnce: ReadonlyArray<ReadonlyArray<RunStepKind>>): Array<Block> {
  const groups = atOnce
    .map((kinds) =>
      steps.filter((step) => kinds.includes(step.kind) && step.each !== StepEach.MODULE && !step.isRepair)
    )
    .filter((group) => group.length > 1);
  const blocks: Array<Block> = [];
  for (const step of steps) {
    const group = groups.find((members) => members.includes(step));
    const frame = frameOf(step, group !== undefined);
    const last = blocks.at(-1);
    if (last && frame && last.frame === frame && last.group === group) last.steps.push(step);
    else blocks.push({ frame, group, steps: [step] });
  }
  return blocks.map((block) =>
    block.frame !== "modules" && block.steps.length === 1 ? { ...block, frame: null } : block
  );
}

function frameOf(step: FlowStep, isAtOnce: boolean): GraphFrame | null {
  if (step.each === StepEach.MODULE) return "modules";
  if (isAtOnce) return "parallel";
  return step.gate === StepGate.REVIEW ? "verdicts" : null;
}

function rightOf({ width, x }: Pick<Box, "x" | "width">): number {
  return x + width;
}

function middleOf({ height, y }: Box): number {
  return y + height / 2;
}

function rowOf(count: number): Pick<Box, "x" | "width"> {
  const width = count * ROW_STEP.width + (count - 1) * ROW_GAP;
  return { width, x: (STEP.width - width) / 2 };
}

/** The boxes of the steps of one block: one under another, or side by side around the middle of the column. */
function boxesOf({ frame, steps }: Block, top: number): Array<Box> {
  const y = frame ? top + FRAME_HEAD : top;
  if (frame !== "parallel") return steps.map((_, index) => ({ ...STEP, x: 0, y: y + index * (STEP.height + GAP) }));
  const { x } = rowOf(steps.length);
  return steps.map((_, index) => ({ ...ROW_STEP, x: x + index * (ROW_STEP.width + ROW_GAP), y }));
}

/** Where the lane on the right begins, so that neither its items nor the way back in it meet steps side by side. */
function laneOf(blocks: ReadonlyArray<Block>, afterRepair: FlowStep | undefined): number {
  const needed = blocks
    .filter(({ frame }) => frame === "parallel")
    .map(({ steps }) => {
      const right = rightOf(rowOf(steps.length)) + FRAME_PADDING;
      const hasNeighbour = steps.some(
        (step) => step === afterRepair || step.endsUnchanged || (step.gate !== null && step.returnsTo === null)
      );
      return right + (hasNeighbour ? LANE_GAP : LANE_CLEARANCE - STEP.width / 2);
    });
  return Math.max(STEP.width + LANE_GAP, ...needed);
}

/**
 * The flow as a picture: the way forward goes down one column, and what is sent back goes through the lane on its
 * right, where the repair step stands. It says the same as `nextSteps` on the server, which skips that step on the
 * way forward and collects neighbouring verdicts. A step that returns to itself has no line.
 *
 * `atOnce` lists the steps that run at the same time. A group is a whole block: it is ignored inside the steps
 * repeated for each module, and has to take in all of the neighbouring verdicts or none.
 */
export function flowGraph(
  steps: ReadonlyArray<FlowStep>,
  atOnce: ReadonlyArray<ReadonlyArray<RunStepKind>> = []
): FlowGraphModel {
  const blocks = blocksOf(steps, atOnce);
  const repairAt = steps.findIndex((step) => step.isRepair);
  const repair = steps[repairAt];
  const afterRepair = repair ? steps[repairAt + 1] : undefined;
  const laneX = laneOf(blocks, afterRepair);

  const items: Array<GraphItem> = [];
  const lines: Array<GraphLine> = [];
  const ways: FlowGraphModel["ways"] = [];
  /** What stands for a step outside its block: a frame whose steps are left together, or the step. */
  const exits = new Map<RunStepKind, GraphItem>();
  /** The same for lines that come in. Verdicts are heard one by one, so each of them can be reached. */
  const entries = new Map<RunStepKind, GraphItem>();

  const start = addMark("start", "start", 0, 0);
  let previous: GraphItem = start;
  let bottom = start.height;

  for (const block of blocks) {
    const shown = { ...block, steps: block.steps.filter((step) => !step.isRepair) };
    if (shown.steps.length === 0) continue;
    const top = bottom + GAP;
    const boxes = boxesOf(shown, top);
    bottom = Math.max(...boxes.map(({ height, y }) => y + height));
    let frame: GraphItem | null = null;
    if (block.frame) {
      bottom += FRAME_PADDING;
      const x = Math.min(...boxes.map((box) => box.x)) - FRAME_PADDING;
      const hasRepair = shown.steps.length < block.steps.length;
      const right = hasRepair ? laneX + STEP.width : Math.max(...boxes.map(rightOf));
      frame = add({
        frame: block.frame,
        height: bottom - top,
        id: `${block.frame}-${shown.steps[0]?.kind}`,
        type: "frame",
        width: right + FRAME_PADDING - x,
        x,
        y: top
      });
      goOnTo(frame, shown.steps[0]?.kind);
    }
    for (const [index, step] of shown.steps.entries()) {
      const item = add({ ...(boxes[index] as Box), id: step.kind, step, type: "step" });
      exits.set(step.kind, frame && block.frame !== "modules" ? frame : item);
      entries.set(step.kind, frame && block.frame === "parallel" ? frame : item);
      if (block.frame === "parallel") continue;
      if (!frame || index > 0) goOnTo(item, step.kind);
      previous = item;
    }
    if (frame) previous = frame;
  }
  const columnRight = Math.max(...items.map(rightOf));
  goOnTo(addMark("end", "end", 0, bottom + GAP), null);
  bottom += GAP + MARK_HEIGHT;

  const beside = afterRepair && entries.get(afterRepair.kind);
  if (repair && beside) {
    const y = middleOf(beside) - STEP.height / 2;
    const item = add({ ...STEP, id: repair.kind, step: repair, type: "step", x: laneX, y });
    entries.set(repair.kind, item);
    lines.push({ ...ends(item, beside), kind: "forward", sourceSide: "top", targetSide: "top" });
  }

  for (const step of steps) {
    const source = exits.get(step.kind);
    if (!source) continue;
    if (step.endsUnchanged) {
      const mark = addMark("unchanged", `unchanged-${step.kind}`, laneX, middleOf(source) - MARK_HEIGHT / 2);
      lines.push({ ...ends(source, mark), kind: "exit", sourceSide: "right", targetSide: "left" });
    }
    if (step.gate !== null && step.returnsTo !== step.kind) sendBack(step, source);
  }

  for (const [index, line] of lines.entries()) {
    if (line.kind !== "return" || line.turnX === null) continue;
    line.isBranch = lines.slice(index + 1).some((other) => other.kind === "return" && meets(other, line));
  }

  const left = Math.min(...items.map(({ x }) => x));
  const turns = lines.flatMap((line) => (line.kind === "return" && line.turnX !== null ? [line.turnX] : []));
  const right = Math.max(...items.map(rightOf), ...turns.map((turnX) => turnX + TURN_LABEL));
  return {
    columnX: STEP.width / 2 - left,
    height: bottom,
    items: items.map((item) => ({ ...item, x: item.x - left })),
    lines: lines.map((line) =>
      line.kind === "return" && line.turnX !== null ? { ...line, turnX: line.turnX - left } : line
    ),
    ways,
    width: right - left
  };

  function add(item: GraphItem): GraphItem {
    items.push(item);
    return item;
  }

  function addMark(mark: GraphMark, id: string, x: number, y: number): GraphItem {
    return add({ height: MARK_HEIGHT, id, mark, type: "mark", width: STEP.width, x, y });
  }

  function goOnTo(item: GraphItem, before: RunStepKind | null = null): void {
    ways.push({ before, y: item.y - GAP / 2 });
    lines.push({ ...ends(previous, item), kind: "forward", sourceSide: "bottom", targetSide: "top" });
  }

  function sendBack({ kind, returnsTo }: FlowStep, source: GraphItem): void {
    if (returnsTo === null) {
      const mark = addMark("stop", `stop-${kind}`, laneX, middleOf(source) - MARK_HEIGHT / 2);
      lines.push({
        ...ends(source, mark),
        isBranch: false,
        kind: "return",
        sourceSide: "right",
        targetSide: "left",
        turnX: null
      });
      return;
    }
    const target = entries.get(returnsTo);
    if (!target) return;
    const line = ends(source, target);
    if (lines.some(({ id }) => id === line.id)) return;
    const isToRepair = returnsTo === repair?.kind;
    const isBeside = isToRepair && source === beside;
    lines.push({
      ...line,
      isBranch: false,
      kind: "return",
      sourceSide: "right",
      targetSide: isBeside ? "left" : isToRepair ? "bottom" : "right",
      turnX: isBeside ? null : isToRepair ? laneX + STEP.width / 2 : columnRight + TURN_GAP
    });
  }
}

function ends(source: GraphItem, target: GraphItem): Pick<LineEnds, "id" | "source" | "target"> {
  return { id: `${source.id}>${target.id}`, source: source.id, target: target.id };
}

function meets(a: GraphLine, b: GraphLine): boolean {
  return a.target === b.target && a.targetSide === b.targetSide;
}
