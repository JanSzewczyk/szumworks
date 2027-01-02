import { stepsOf } from "@szumworks/shared/flow";
import { isRunOpen, RunStatus, type RunSummary } from "@szumworks/shared/run";
import type { Member, MemberRole } from "@szumworks/shared/team";

export const MemberStatus = {
  FREE: "idle",
  OFF: "off",
  WAITING_MEMBER: "waitingMember",
  WAITING_USER: "waitingUser",
  WORKING: "working"
} as const;

export type MemberStatus = (typeof MemberStatus)[keyof typeof MemberStatus];

const WAITS_FOR_USER = new Set<RunStatus>([
  RunStatus.BLOCKED,
  RunStatus.STOPPED,
  RunStatus.WAITING_ANSWER,
  RunStatus.WAITING_DECISION
]);

/** Roles the run may still need: those of the steps ahead, and of the steps an objection can send it back to. */
function rolesAhead({ currentStep, flow, flowPlan }: RunSummary): Set<MemberRole | null> {
  const steps = stepsOf({ flow, flowPlan });
  const current = steps.findIndex((step) => step.kind === currentStep?.kind);
  const ahead = steps.slice(Math.max(0, current));
  const returns = ahead.map((step) => steps.findIndex((item) => item.kind === step.returnsTo)).filter((i) => i >= 0);
  const start = Math.min(Math.max(0, current), ...returns);
  return new Set(
    steps.filter((step, index) => index >= current || (index >= start && !step.isOnce)).map((step) => step.role)
  );
}

/**
 * Someone with work in an open run waits for whoever holds it up. Someone whose part is over is free, also while the
 * run goes on, and so is everyone in a run that only waits for GitHub, a limit or a place.
 */
export function memberStatus({ enabled, id, settings }: Member, runs: Array<RunSummary>): MemberStatus {
  const mine = runs.filter((run) => isRunOpen(run.status) && (run.workingIds.includes(id) || run.crew.includes(id)));
  if (mine.some((run) => run.workingIds.includes(id))) return MemberStatus.WORKING;
  if (!enabled) return MemberStatus.OFF;
  const needed = mine.filter((run) => rolesAhead(run).has(settings.role));
  if (needed.some((run) => WAITS_FOR_USER.has(run.status))) return MemberStatus.WAITING_USER;
  return needed.some((run) => run.status === RunStatus.RUNNING) ? MemberStatus.WAITING_MEMBER : MemberStatus.FREE;
}
