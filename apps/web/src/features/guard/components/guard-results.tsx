import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@szum-tech/design-system";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";

import { OutcomeBadge } from "~/features/schedule";
import { formatWhen } from "~/utils/format-when";
import type { GuardedProject } from "../utils/guard-overview";

/** A phone has room only for the project and its result. */
const WIDE = "max-lg:hidden";

type GuardResultsProps = {
  projects: Array<GuardedProject>;
  now: Date;
};

/** The state of every guarded project. A row opens its schedule, with each check. */
export function GuardResults({ projects, now }: GuardResultsProps) {
  const { t } = useTranslation(["guard", "common", "schedule"]);

  return (
    <Table aria-label={t("results")} className="lg:table-fixed">
      <TableHeader>
        <TableRow>
          <TableHead scope="col">{t("common:project")}</TableHead>
          <TableHead className={WIDE} scope="col">
            {t("checks")}
          </TableHead>
          <TableHead className={`${WIDE} lg:w-1/6`} scope="col">
            {t("last")}
          </TableHead>
          <TableHead className="lg:w-1/6" scope="col">
            {t("schedule:result")}
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {projects.map(({ id, name, enabled, total, lastRunAt, outcome, problems }) => (
          <TableRow className="relative" key={id}>
            <TableCell className="py-3 whitespace-normal">
              <Link
                className="font-medium wrap-anywhere after:absolute after:inset-0"
                params={{ projectId: id }}
                search={{ tab: "schedule" }}
                to="/projects/$projectId"
              >
                {name}
              </Link>
            </TableCell>
            <TableCell className={`${WIDE} text-muted-foreground`}>{t("partOf", { part: enabled, total })}</TableCell>
            <TableCell className={WIDE}>{lastRunAt ? formatWhen(lastRunAt, now) : "–"}</TableCell>
            <TableCell>
              <OutcomeBadge outcome={outcome}>
                {problems > 0 ? t("problemCount", { count: problems }) : null}
              </OutcomeBadge>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
