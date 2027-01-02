import type { RunStepKind } from "@szumworks/shared/types/flow";

/** The id of the "+" after a step. That of a step is its kind. */
export function placeId(after: RunStepKind): string {
  return `place-${after}`;
}

export function focusStep(graph: HTMLElement | null, kind: RunStepKind): void {
  graph?.querySelector<HTMLElement>(`[data-id="${kind}"]`)?.focus();
}

export function focusPlace(graph: HTMLElement | null, after: RunStepKind): void {
  graph?.querySelector<HTMLElement>(`[data-id="${placeId(after)}"] button`)?.focus();
}
