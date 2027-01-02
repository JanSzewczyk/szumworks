import {
  Empty,
  EmptyHeader,
  EmptyTitle,
  Table,
  TableBody,
  TableHead,
  TableHeader,
  TableRow
} from "@szum-tech/design-system";
import { cn } from "@szum-tech/design-system/utils";
import { useTranslation } from "react-i18next";

import { type WorkEntry, WorkRow } from "./work-row";

/** The widths of the columns, which are fixed where there is room for all of them. */
const WIDTHS = {
  few: { end: "lg:w-1/6", project: "lg:w-1/6", state: "lg:w-1/4" },
  many: { end: "lg:w-[17%]", project: "lg:w-[14%]", state: "lg:w-[21%]" }
};

/** Work in the same state stands together and has a body of its own. */
function groupsOf(entries: Array<WorkEntry>): Array<[string, Array<WorkEntry>]> {
  const groups = new Map<string, Array<WorkEntry>>();
  for (const entry of entries) groups.set(entry.state.phase, [...(groups.get(entry.state.phase) ?? []), entry]);
  return [...groups];
}

type WorkTableProps = {
  label: string;
  entries: Array<WorkEntry>;
  /** What the rows are, when they are not tasks. */
  heading?: string;
  /** What to say when there are no rows. */
  nothing: string;
};

export function WorkTable({ label, entries, heading, nothing }: WorkTableProps) {
  const { t } = useTranslation(["work", "common"]);
  const hasAgents = entries.some((entry) => entry.agent !== undefined);
  const widths = hasAgents ? WIDTHS.many : WIDTHS.few;

  if (entries.length === 0) {
    return (
      <Empty className="border border-dashed">
        <EmptyHeader>
          <EmptyTitle>{nothing}</EmptyTitle>
        </EmptyHeader>
      </Empty>
    );
  }

  return (
    <Table aria-label={label} className="lg:table-fixed">
      <TableHeader>
        <TableRow>
          {hasAgents ? (
            <TableHead className="w-8 pr-0 lg:hidden" scope="col">
              <span className="sr-only">{t("state")}</span>
            </TableHead>
          ) : null}
          <TableHead className="w-10 pr-0" scope="col">
            <span className="sr-only">{t("priority")}</span>
          </TableHead>
          <TableHead scope="col">{heading ?? t("task")}</TableHead>
          {hasAgents ? (
            <TableHead className="max-lg:hidden lg:w-[18%] xl:w-[15%]" scope="col">
              {t("agent")}
            </TableHead>
          ) : null}
          <TableHead className={cn("max-lg:hidden", widths.project)} scope="col">
            {t("common:project")}
          </TableHead>
          <TableHead className={cn("max-lg:hidden", widths.state)} scope="col">
            {t("state")}
          </TableHead>
          <TableHead className={cn("max-lg:w-px", widths.end)} scope="col">
            <span className="sr-only">{t("action")}</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      {groupsOf(entries).map(([phase, group]) => (
        /* A body drops the line under its last row, which here divides it from the next one. */
        <TableBody className="[&:not(:last-child)_tr:last-child]:border-b" key={phase}>
          {group.map((entry) => (
            <WorkRow entry={entry} key={entry.key} />
          ))}
        </TableBody>
      ))}
    </Table>
  );
}
