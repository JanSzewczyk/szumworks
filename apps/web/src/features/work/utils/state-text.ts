import type { TFunction } from "i18next";

/** Where a piece of work of the foreman or the guard stands. */
export type WorkStateValue =
  /** `text` is the current step, or what the run waits for while it keeps its place. */
  | { phase: "working"; text: string; waitsFor?: "limit" | "user" }
  /** It starts by itself; `why` says what it waits for. With `isOff` only once the factory is on. */
  | { phase: "queued"; why?: string; isOff?: boolean }
  /** It will not start without a change, for which `text` gives the reason. */
  | { phase: "held"; text: string; waitsForUser: boolean; detail?: string }
  /** What a check found. */
  | { phase: "problem"; text: string }
  /** `text` is the time. */
  | { phase: "planned"; text: string };

export function stateText(state: WorkStateValue, t: TFunction<"work">): string {
  if (state.phase !== "queued") return state.text;
  return state.isOff ? t("factoryOff") : t("queued");
}
