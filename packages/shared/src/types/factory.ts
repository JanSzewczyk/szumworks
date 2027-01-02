/** Why work does not start now. Codes, so the interface can say it in either language. */
export const HoldReason = {
  BUDGET: "budget",
  /** The run would work in a container, and Docker is not running. */
  CONTAINER: "container",
  FACTORY_OFF: "factory-off",
  GATE_NOT_GREEN: "gate-not-green",
  LINE_OFF: "line-off",
  PROJECT_OFF: "project-off",
  PROJECT_RUNS: "project-runs",
  /** The engine refused it for another reason, which `detail` gives. */
  REFUSED: "refused",
  REVIEWS: "reviews",
  RUNS: "runs",
  /** A slice waits until the ones before it are merged. */
  SLICE: "slice"
} as const;

export type HoldReason = (typeof HoldReason)[keyof typeof HoldReason];

/** Reasons that go away by themselves: a place, an earlier slice, or the factory switched on. */
export type QueuedReason =
  typeof HoldReason.FACTORY_OFF | typeof HoldReason.PROJECT_RUNS | typeof HoldReason.RUNS | typeof HoldReason.SLICE;

/** Reasons that stay until something changes. */
export type HeldReason = Exclude<HoldReason, QueuedReason>;
