/** What all trials would cost if each took what the original run did. */
export function estimateUsd(costs: ReadonlyArray<number>, trials: number, variants: number): number {
  return costs.reduce((sum, cost) => sum + cost, 0) * trials * variants;
}
