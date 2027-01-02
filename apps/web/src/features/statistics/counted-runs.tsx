import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger
} from "@szum-tech/design-system";
import { formatDateTime } from "@szumworks/shared/i18n/language";
import { type CountedRun, type Mean, rateOf, type Share } from "@szumworks/shared/statistics";
import { Link } from "@tanstack/react-router";
import * as React from "react";
import { useTranslation } from "react-i18next";

import { formatPercent, formatUsd } from "~/components/format";
import { RunStatus } from "~/features/runs/run-status";

/** The runs the numbers of the page were made from, by id. */
export const RunsContext = React.createContext<Record<string, CountedRun>>({});

type RunListProps = {
  ids: Array<string>;
};

export function RunList({ ids }: RunListProps) {
  const runs = React.use(RunsContext);

  return (
    <ul className="flex flex-col gap-3">
      {ids.map((id) => {
        const run = runs[id];
        return run ? (
          <li className="flex flex-wrap items-center justify-between gap-2" key={id}>
            <div className="min-w-0">
              <Link className="text-primary-text wrap-anywhere" params={{ runId: id }} to="/runs/$runId">
                {run.title}
              </Link>
              <div className="text-mute">
                {run.projectName}, {formatDateTime(run.createdAt, "short")}, {formatUsd(run.costUsd)}
              </div>
            </div>
            <RunStatus status={run.status} />
          </li>
        ) : null;
      })}
    </ul>
  );
}

type CountedProps = {
  ids: Array<string>;
  /** The number as it is shown. */
  children: string;
};

/** A number that leads to the runs it was made from. */
export function Counted({ ids, children }: CountedProps) {
  const { t } = useTranslation("statistics");

  if (ids.length === 0) return <span className="text-muted-foreground">{t("noData")}</span>;
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button aria-label={t("open", { label: children })} className="h-auto p-0" variant="link">
          {children}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-svh overflow-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t("behind")}</DialogTitle>
          <DialogDescription>{t("behindHint")}</DialogDescription>
        </DialogHeader>
        <RunList ids={ids} />
      </DialogContent>
    </Dialog>
  );
}

type ShareValueProps = {
  share: Share;
};

/** A percentage with the number of runs next to it. */
export function ShareValue({ share }: ShareValueProps) {
  const { t } = useTranslation("statistics");
  const rate = rateOf(share);
  const values = { hits: share.hits.length, percent: formatPercent(rate ?? 0), total: share.runs.length };

  return <Counted ids={share.runs}>{t("share", values)}</Counted>;
}

type MeanValueProps = {
  mean: Mean;
  format(value: number): string;
};

export function MeanValue({ mean, format }: MeanValueProps) {
  const { t } = useTranslation("statistics");

  if (mean.value === null) return <span className="text-muted-foreground">{t("noData")}</span>;
  return <Counted ids={mean.runs}>{t("mean", { count: mean.runs.length, value: format(mean.value) })}</Counted>;
}
