import { TableHead, TableHeader, TableRow } from "@szum-tech/design-system";
import { useTranslation } from "react-i18next";

type ScheduleHeaderProps = {
  /** Titles of the columns; the one with the actions comes after them. */
  columns: Array<string>;
};

/** The header both tables of a project share. */
export function ScheduleHeader({ columns }: ScheduleHeaderProps) {
  const { t } = useTranslation("common");

  return (
    <TableHeader>
      <TableRow>
        {columns.map((column) => (
          <TableHead key={column}>{column}</TableHead>
        ))}
        <TableHead>
          <span className="sr-only">{t("actions")}</span>
        </TableHead>
      </TableRow>
    </TableHeader>
  );
}
