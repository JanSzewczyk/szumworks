import { type HeldReason, HoldReason, type QueuedReason } from "@szumworks/shared/types/factory";

const QUEUED: Record<QueuedReason, true> = {
  [HoldReason.FACTORY_OFF]: true,
  [HoldReason.PROJECT_RUNS]: true,
  [HoldReason.RUNS]: true,
  [HoldReason.SLICE]: true
};

/** Whether the task is on hold: it will not start until something changes. Otherwise it is in the queue. */
export function isOnHold(reason: HoldReason | null): reason is HeldReason {
  return reason !== null && !(reason in QUEUED);
}
