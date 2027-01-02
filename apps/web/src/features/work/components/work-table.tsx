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
import { useTranslation } from "react-i18next";

import { type WorkItem, WorkRow } from "./work-row";

type WorkTableProps = {
  label: string;
  items: Array<WorkItem>;
  /** What the rows are, when they are not tasks. */
  heading?: string;
  /** What to say when there are no rows. */
  nothing: string;
};

export function WorkTable({ label, items, heading, nothing }: WorkTableProps) {
  const { t } = useTranslation(["work", "common"]);

  if (items.length === 0) {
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
          <TableHead className="w-10 pr-0" scope="col">
            <span className="sr-only">{t("priority")}</span>
          </TableHead>
          <TableHead scope="col">{heading ?? t("task")}</TableHead>
          <TableHead className="max-lg:hidden lg:w-1/6" scope="col">
            {t("common:project")}
          </TableHead>
          <TableHead className="max-lg:hidden lg:w-1/4" scope="col">
            {t("state")}
          </TableHead>
          <TableHead className="max-lg:w-px lg:w-1/6" scope="col">
            <span className="sr-only">{t("action")}</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {items.map((item) => (
          <WorkRow item={item} key={item.key} />
        ))}
      </TableBody>
    </Table>
  );
}
