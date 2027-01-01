import { RunFlow } from "@szumworks/shared/types/flow";
import i18next from "i18next";

/** What a flow is called everywhere. A routine's flow has the routine's name. */
export function flowName(flow: RunFlow): string {
  switch (flow) {
    case RunFlow.FEATURE:
    case RunFlow.MODULES:
    case RunFlow.TASK:
      return i18next.t(`flows:names.${flow}`);
    default:
      return i18next.t(`schedule:routines.${flow}.title`);
  }
}

export function isRunFlow(value: string): value is RunFlow {
  return (Object.values(RunFlow) as Array<string>).includes(value);
}
