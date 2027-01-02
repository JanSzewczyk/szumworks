import { RunFlow } from "@szumworks/shared/flow";
import { RoutineKind } from "@szumworks/shared/routine";
import { ChangeClass, STOPPED_BY_USER, type Stop } from "@szumworks/shared/statistics";
import i18next from "i18next";

function isRoutine(flow: RunFlow): flow is RoutineKind {
  return (Object.values(RoutineKind) as Array<string>).includes(flow);
}

export function flowName(flow: RunFlow): string {
  return isRoutine(flow) ? i18next.t(`schedule:routines.${flow}.title`) : i18next.t(`flows:names.${flow}`);
}

export function changeClassName(changeClass: ChangeClass): string {
  return changeClass === ChangeClass.DEPENDENCIES
    ? flowName(RunFlow.DEPENDENCIES)
    : i18next.t(`tasks:lines.${changeClass}`);
}

export function reasonName(reason: Stop["reason"]): string {
  return reason === STOPPED_BY_USER ? i18next.t("statistics:stoppedByUser") : i18next.t(`runs:failures.${reason}`);
}
