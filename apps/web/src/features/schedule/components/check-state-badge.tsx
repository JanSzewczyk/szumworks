import { Badge, Spinner } from "@szum-tech/design-system";
import type { Check } from "@szumworks/shared/schemas/check";
import type { CheckOutcome } from "@szumworks/shared/types/check";
import type * as React from "react";
import { useTranslation } from "react-i18next";

import { checkState, outcomeState } from "../utils/labels";

type StateBadgeProps = {
  state: ReturnType<typeof checkState>;
  className?: string | undefined;
  children?: React.ReactNode;
};

function StateBadge({ state: { icon: Icon, label, variant }, className, children }: StateBadgeProps) {
  return (
    <Badge className={className} variant={variant}>
      {Icon ? <Icon data-icon="inline-start" /> : <Spinner aria-hidden="true" data-icon="inline-start" />}
      {children ?? label}
    </Badge>
  );
}

type CheckStateBadgeProps = {
  check: Check;
  className?: string | undefined;
};

/** The last result of a check, or that it waits or runs now. */
export function CheckStateBadge({ check, className }: CheckStateBadgeProps) {
  /** Renders again when the language changes. */
  useTranslation(["schedule", "common"]);

  return <StateBadge className={className} state={checkState(check)} />;
}

type OutcomeBadgeProps = {
  /** `null`: nothing has run yet. */
  outcome: CheckOutcome | null;
  /** Says more than the name of the outcome. */
  children?: React.ReactNode;
};

/** The same look for the result of several checks. */
export function OutcomeBadge({ outcome, children }: OutcomeBadgeProps) {
  useTranslation("schedule");

  return <StateBadge state={outcomeState(outcome)}>{children}</StateBadge>;
}
