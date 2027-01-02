import { Badge, Spinner } from "@szum-tech/design-system";
import type { Check } from "@szumworks/shared/schemas/check";
import { useTranslation } from "react-i18next";

import { checkState } from "../utils/labels";

type CheckStateBadgeProps = {
  check: Check;
  className?: string | undefined;
};

/** The last result of a check, or that it runs now. */
export function CheckStateBadge({ check, className }: CheckStateBadgeProps) {
  /** Renders again when the language changes. */
  useTranslation(["schedule", "common"]);
  const { icon: Icon, label, variant } = checkState(check);

  return (
    <Badge className={className} variant={variant}>
      {Icon ? <Icon data-icon="inline-start" /> : <Spinner aria-hidden="true" data-icon="inline-start" />}
      {label}
    </Badge>
  );
}
