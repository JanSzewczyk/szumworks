import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle, Spinner } from "@szum-tech/design-system";
import { useTranslation } from "react-i18next";

import { folderName } from "../utils/repository-query";

/** In place of what the scan is going to fill in. */
export function Scanning({ repository }: { repository: string }) {
  const { t } = useTranslation("projects");

  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Spinner aria-hidden="true" />
        </EmptyMedia>
        <EmptyTitle role="status">{t("add.scanningTitle", { name: folderName(repository) })}</EmptyTitle>
        <EmptyDescription>{t("add.scanningHint")}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}
