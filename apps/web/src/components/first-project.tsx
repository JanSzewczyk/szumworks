import { Button, Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@szum-tech/design-system";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";

type FirstProjectProps = {
  /** Why the page needs a project. */
  hint: string;
  title: string;
};

/** Stands in for the content of a page that needs a project when there is none yet. */
export function FirstProject({ hint, title }: FirstProjectProps) {
  const { t } = useTranslation("common");

  return (
    <Empty className="border border-dashed">
      <EmptyHeader>
        <EmptyTitle>{title}</EmptyTitle>
        <EmptyDescription>{hint}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button asChild>
          <Link to="/projects/new">{t("addProject")}</Link>
        </Button>
      </EmptyContent>
    </Empty>
  );
}
