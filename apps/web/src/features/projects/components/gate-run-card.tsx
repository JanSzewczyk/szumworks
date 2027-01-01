import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle
} from "@szum-tech/design-system";
import { formatDateTime } from "@szumworks/shared/i18n/language";
import type { GateRun, ModuleInput } from "@szumworks/shared/schemas/project";
import { GateStatus } from "@szumworks/shared/types/project";
import { useTranslation } from "react-i18next";

import { GateSteps } from "~/components/ui/gate-steps";

const RUN_VARIANTS = {
  [GateStatus.RUNNING]: "primary",
  [GateStatus.PASSED]: "success",
  [GateStatus.FAILED]: "error",
  [GateStatus.INTERRUPTED]: "warning"
} as const;

type GateRunCardProps = {
  run: GateRun | null;
  modules: Array<ModuleInput>;
};

export function GateRunCard({ run, modules }: GateRunCardProps) {
  const { t } = useTranslation("projects");

  if (!run) {
    return (
      <Empty className="border border-dashed">
        <EmptyHeader>
          <EmptyTitle>{t("gate.never")}</EmptyTitle>
          <EmptyDescription>{t("gate.neverHint")}</EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          {t("gate.title")} <Badge variant={RUN_VARIANTS[run.status]}>{t(`gate.run.${run.status}`)}</Badge>
        </CardTitle>
        <CardDescription>
          {run.ref} ({run.commit.slice(0, 7)}), {formatDateTime(run.startedAt, "medium")}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <GateSteps moduleName={(path) => modules.find((module) => module.path === path)?.name} steps={run.steps} />
      </CardContent>
    </Card>
  );
}
