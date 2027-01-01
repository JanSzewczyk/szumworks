import { useTranslation } from "react-i18next";

import { FirstProject } from "~/features/projects/components/first-project";

export function NoProjects() {
  const { t } = useTranslation("team");

  return (
    <>
      <h1 className="text-heading-h1">{t("title")}</h1>
      <FirstProject hint={t("firstProjectHint")} title={t("firstProject")} />
    </>
  );
}
