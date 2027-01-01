import { Status, StatusIndicator, StatusLabel } from "@szum-tech/design-system";
import type { RunStatus as Value } from "@szumworks/shared/types/run";
import { useTranslation } from "react-i18next";

import { RUN_VARIANTS } from "../constants/labels";

type RunStatusProps = {
  status: Value;
};

export function RunStatus({ status }: RunStatusProps) {
  const { t } = useTranslation("runs");

  return (
    <Status variant={RUN_VARIANTS[status]}>
      <StatusIndicator />
      <StatusLabel>{t(`status.${status}`)}</StatusLabel>
    </Status>
  );
}
