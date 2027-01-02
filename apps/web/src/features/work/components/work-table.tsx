import {
  Empty,
  EmptyHeader,
  EmptyTitle,
  SortableContent,
  SortableItem,
  Table,
  TableBody,
  TableHead,
  TableHeader,
  TableRow
} from "@szum-tech/design-system";
import { cn } from "@szum-tech/design-system/utils";
import { useTranslation } from "react-i18next";

import { type WorkEntry, WorkRow } from "./work-row";
import { type Sorting, WorkSorting } from "./work-sorting";

/** The widths of the columns, which are fixed where there is room for all of them. */
const WIDTHS = {
  few: { end: "lg:w-1/6", project: "lg:w-1/6", state: "lg:w-1/4" },
  many: { end: "lg:w-[17%]", project: "lg:w-[14%]", state: "lg:w-[21%]" }
};

const MOVABLE = "movable";

/** Work in the same state stands together and has a body of its own, and so does the work that can be moved. */
function groupsOf(entries: Array<WorkEntry>): Array<[string, Array<WorkEntry>]> {
  const groups = new Map<string, Array<WorkEntry>>();
  for (const entry of entries) {
    const name = entry.isMovable ? MOVABLE : entry.state.phase;
    groups.set(name, [...(groups.get(name) ?? []), entry]);
  }
  return [...groups];
}

/** The lines belong to the cells, because those of a collapsed table stay behind when a row is dragged. */
const LINES =
  "border-separate border-spacing-0 [&_td]:border-b [&_th]:border-b [&_tbody:last-child_tr:last-child_td]:border-b-0";

/** The row under the hand lies above the others, which have buttons of their own. */
const DRAGGED =
  "data-dragging:z-20 data-dragging:bg-muted data-dragging:opacity-100 data-dragging:outline data-dragging:outline-primary data-dragging:-outline-offset-1";

type WorkTableProps = {
  label: string;
  entries: Array<WorkEntry>;
  /** What the rows are, when they are not tasks. */
  heading?: string;
  /** What to say when there are no rows. */
  nothing: string;
  /** Lets the user move the rows that can be moved. */
  sorting?: Sorting;
};

export function WorkTable({ label, entries, heading, nothing, sorting }: WorkTableProps) {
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

  const table = (
    /* What lies above the links of the rows stays below the header of the page. */
    <Table aria-label={label} className={cn("isolate lg:table-fixed", LINES)}>
      <TableHeader>
        <TableRow>
          {hasAgents ? (
            <TableHead className="w-10 pr-0 lg:w-12" scope="col">
              <span className="sr-only">{t("order")}</span>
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
      {groupsOf(entries).map(([name, group]) =>
        name === MOVABLE ? (
          <SortableContent asChild key={name}>
            <TableBody>
              {group.map((entry) => (
                <SortableItem asChild className={DRAGGED} key={entry.key} value={entry.key}>
                  <WorkRow entry={entry} />
                </SortableItem>
              ))}
            </TableBody>
          </SortableContent>
        ) : (
          <TableBody key={name}>
            {group.map((entry) => (
              <WorkRow entry={entry} key={entry.key} />
            ))}
          </TableBody>
        )
      )}
    </Table>
  );

  if (!sorting) return table;
  return (
    <WorkSorting {...sorting} entries={entries.filter((entry) => entry.isMovable)}>
      {table}
    </WorkSorting>
  );
}
