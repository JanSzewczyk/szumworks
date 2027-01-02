import { Button } from "@szum-tech/design-system";
import type { Project } from "@szumworks/shared/schemas/project";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";

type ChangeLinkProps = {
  project: Pick<Project, "id">;
  /** Whose setting it is: it is changed only on that page. */
  page: "/team/foreman" | "/team/guard";
  /** Says what is changed, and in which project. */
  label: string;
};

/** Opens the dialog of the project at the foreman's or the guard's. */
export function ChangeLink({ project, page, label }: ChangeLinkProps) {
  const { t } = useTranslation("schedule");

  return (
    <Button asChild size="sm" variant="outline">
      <Link aria-label={label} search={{ project: project.id, tab: "config" }} to={page}>
        {t("change")}
      </Link>
    </Button>
  );
}
