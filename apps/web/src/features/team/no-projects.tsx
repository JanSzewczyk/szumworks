import { Button, Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@szum-tech/design-system";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";

export function NoProjects() {
  const { t } = useTranslation(["team", "common"]);

  return (
    <>
      <h1 className="text-heading-h1">{t("title")}</h1>
      <Empty className="border border-dashed">
        <EmptyHeader>
          <EmptyTitle>{t("firstProject")}</EmptyTitle>
          <EmptyDescription>{t("firstProjectHint")}</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button asChild>
            <Link to="/projects/new">{t("common:addProject")}</Link>
          </Button>
        </EmptyContent>
      </Empty>
    </>
  );
}
