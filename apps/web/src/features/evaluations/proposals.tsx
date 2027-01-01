import { Alert, AlertDescription, AlertTitle, Button } from "@szum-tech/design-system";
import type { Proposal } from "@szumworks/shared/schemas/evaluation";
import { CaseSet } from "@szumworks/shared/types/evaluation";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";

import { ConfigChanges } from "~/components/config-changes";
import { formatUsd } from "~/components/format";

type ProposalsProps = {
  proposals: Array<Proposal>;
};

/** A changed team leads to the regression set, and only the user starts it: it costs money. */
export function Proposals({ proposals }: ProposalsProps) {
  const { t } = useTranslation("evaluations");

  return proposals.map((proposal) => (
    <Alert key={proposal.projectId}>
      <AlertTitle>
        {t(proposal.changes.length > 0 ? "proposal" : "proposalNever", { project: proposal.projectName })}
      </AlertTitle>
      <AlertDescription className="flex flex-col items-start gap-2">
        <ConfigChanges changes={proposal.changes} />
        <p>{t("proposalCost", { cost: formatUsd(proposal.costUsd) })}</p>
        <Button asChild size="sm" variant="outline">
          <Link search={{ projectId: proposal.projectId, set: CaseSet.REGRESSION }} to="/evaluations/new">
            {t("runRegression")}
          </Link>
        </Button>
      </AlertDescription>
    </Alert>
  ));
}
