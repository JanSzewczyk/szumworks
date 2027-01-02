import { type FlowStep, type RunFlow, StepActor, StepEach, StepGate } from "@szumworks/shared/types/flow";
import { isVerdictStep } from "@szumworks/shared/utils/flow";
import i18next from "i18next";

export function whoText({ actor, role }: FlowStep): string {
  if (actor === StepActor.USER) return i18next.t("flows:user");
  return role === null ? i18next.t("flows:engine") : i18next.t(`team:roles.${role}`);
}

export function whenText({ each, isOnce, isParallel, isRepair }: FlowStep): string {
  if (isRepair) {
    return each === StepEach.MODULE ? i18next.t("flows:when.repairModule") : i18next.t("flows:when.repair");
  }
  if (isParallel) return i18next.t("flows:when.together");
  if (each !== StepEach.RUN) return i18next.t(`flows:when.${each}`);
  return isOnce ? i18next.t("flows:when.once") : i18next.t("flows:when.always");
}

/** `null` for a step that lets everything through. A verdict that cannot send anything back is still worth naming. */
export function gateText(flow: RunFlow, { gate, kind }: FlowStep): string | null {
  if (gate !== null) return i18next.t(`flows:gates.${gate}`);
  return isVerdictStep(flow, kind) ? i18next.t("flows:advice") : null;
}

export function backText({ gate, returnsTo }: FlowStep): string | null {
  if (gate === null) return null;
  return returnsTo === null
    ? i18next.t("flows:stops")
    : i18next.t("flows:backTo", { step: i18next.t(`runs:steps.${returnsTo}`) });
}

/** On the graph and next to it, where "back to" the step that is being looked at would read oddly. */
export function wayBackText(step: FlowStep): string | null {
  return step.returnsTo === step.kind ? i18next.t("flows:repeats") : backText(step);
}

/** Why a step that is not optional cannot be taken out or moved. */
export function staysText({ actor, gate }: FlowStep): string {
  if (actor === StepActor.USER) return i18next.t("flows:stays.user");
  return gate === StepGate.CHECKS ? i18next.t("flows:stays.checks") : i18next.t("flows:stays.work");
}
