import type { AgentResult } from "@szumworks/shared/schemas/run";
import { FindingSeverity } from "@szumworks/shared/types/run";

const ID = /^AC(\d+):/;

/**
 * What a criterion is called in front of an agent. A slice takes only some of its feature's criteria, so a place in
 * the list and the number in `AC7` would be two different answers to the same question.
 */
export function criterionNumbers(criteria: ReadonlyArray<string>): Array<number> {
  const ids = criteria.map((criterion) => Number(ID.exec(criterion)?.[1] ?? 0));
  return ids.includes(0) || new Set(ids).size < ids.length ? criteria.map((_, index) => index + 1) : ids;
}

/** From the numbers the agent was shown to places in the list, which is what everything else counts by. */
export function withPositions(result: AgentResult, criteria: ReadonlyArray<string>): AgentResult {
  const numbers = criterionNumbers(criteria);
  const judged = result.criteria.map((item) => ({ ...item, criterion: numbers.indexOf(item.criterion) + 1 }));
  /** An objection to a criterion nobody asked about still has to be read by someone. */
  const lost = judged.filter((item) => item.criterion === 0 && !item.met);
  return {
    ...result,
    criteria: judged.filter((item) => item.criterion > 0),
    findings: [
      ...result.findings,
      ...lost.map((item) => ({ file: null, line: null, severity: FindingSeverity.BLOCKING, text: item.evidence }))
    ]
  };
}
