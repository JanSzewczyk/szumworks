import { STOPPED_BY_USER } from "@szumworks/shared/constants/statistics";
import type { Stop } from "@szumworks/shared/schemas/statistics";
import { ChangeClass } from "@szumworks/shared/types/statistics";
import i18next from "i18next";

import { flowName } from "~/components/flow-name";

export function changeClassName(changeClass: ChangeClass): string {
  return changeClass === ChangeClass.DEPENDENCIES || changeClass === ChangeClass.DEV_TOOLS
    ? flowName(changeClass)
    : i18next.t(`tasks:lines.${changeClass}`);
}

export function reasonName(reason: Stop["reason"]): string {
  return reason === STOPPED_BY_USER ? i18next.t("statistics:stoppedByUser") : i18next.t(`runs:failures.${reason}`);
}
