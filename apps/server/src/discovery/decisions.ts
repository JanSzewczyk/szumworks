import { ImprovementState } from "@szumworks/shared/improvement";
import { eq } from "drizzle-orm";
import type { AppDatabase } from "#db/client";
import { discovery, improvements } from "#db/schema";

/** How much the server knew of each piece of evidence. */
export type Known = Record<string, number>;

/**
 * Writes down what the user made of a proposal, by whichever way: its buttons, the board or a removed card. A no
 * remembers what was known at that moment, so that only something later can bring the proposal back. Call it in the
 * transaction that changes the card.
 */
export function decideProposal(orm: AppDatabase["orm"], taskId: string, isAccepted: boolean, time: Date): void {
  const row = orm.select().from(improvements).where(eq(improvements.taskId, taskId)).get();
  if (!row || row.state === ImprovementState.REJECTED) return;
  if (isAccepted && row.state === ImprovementState.ACCEPTED) return;
  const seen = orm.select().from(discovery).where(eq(discovery.projectId, row.projectId)).get()?.seen ?? [];
  const known: Known = Object.fromEntries(seen.map(({ id, level }) => [id, level]));
  orm
    .update(improvements)
    .set({
      decidedAt: time,
      knownAtDecision: isAccepted ? null : known,
      state: isAccepted ? ImprovementState.ACCEPTED : ImprovementState.REJECTED
    })
    .where(eq(improvements.id, row.id))
    .run();
}
