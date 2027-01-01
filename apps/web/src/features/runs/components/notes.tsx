import { Badge } from "@szum-tech/design-system";
import type { ReviewNote } from "@szumworks/shared/schemas/run";
import { FindingSeverity } from "@szumworks/shared/types/run";
import { useTranslation } from "react-i18next";

type NotesProps = {
  notes: Array<ReviewNote>;
};

/** What the team or the server has found wrong, the blocking ones first. */
export function Notes({ notes }: NotesProps) {
  const { t } = useTranslation(["runs", "team"]);
  const sorted = notes.toSorted(
    (a, b) => Number(b.severity === FindingSeverity.BLOCKING) - Number(a.severity === FindingSeverity.BLOCKING)
  );

  return (
    <ul className="flex flex-col gap-3">
      {sorted.map((note) => (
        <li className="border-border flex flex-col gap-2 rounded border p-4" key={note.id}>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={note.severity === FindingSeverity.BLOCKING ? "error" : "secondary"}>
              {t(`notes.severity.${note.severity}`)}
            </Badge>
            <span className="text-mute wrap-anywhere">
              {t(`team:roles.${note.role}`)}
              {note.file ? `, ${note.file}${note.line === null ? "" : `:${note.line}`}` : ""}
            </span>
          </div>
          <p className="text-body-sm wrap-anywhere whitespace-pre-wrap">{note.text}</p>
        </li>
      ))}
    </ul>
  );
}
