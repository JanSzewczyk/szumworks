import { Spinner, TabsList, TabsTrigger } from "@szum-tech/design-system";
import type { GateRun } from "@szumworks/shared/schemas/project";
import { GateStatus } from "@szumworks/shared/types/project";
import { CircleXIcon, TriangleAlertIcon } from "lucide-react";
import { useTranslation } from "react-i18next";

import { PROJECT_TABS } from "../utils/project-tab";
import { ScheduleMark } from "../utils/schedule-mark";

type GateMarkProps = {
  status: GateRun["status"];
};

/** What the gate tab needs you to know without opening it; a green gate says nothing. */
function GateMark({ status }: GateMarkProps) {
  const { t } = useTranslation("projects");

  switch (status) {
    case GateStatus.RUNNING:
      return <Spinner aria-label={t("marks.running")} className="text-primary-text" />;
    case GateStatus.FAILED:
      return <CircleXIcon aria-label={t("marks.failed")} className="text-error" role="img" />;
    case GateStatus.INTERRUPTED:
      return <TriangleAlertIcon aria-label={t("marks.interrupted")} className="text-warning-text" role="img" />;
    default:
      return null;
  }
}

/** The same for the schedule tab, where all being well says nothing either. */
function ScheduleStateMark({ mark }: { mark: ScheduleMark }) {
  const { t } = useTranslation("projects");

  switch (mark) {
    case ScheduleMark.RUNNING:
      return <Spinner aria-label={t("marks.running")} className="text-primary-text" />;
    case ScheduleMark.PROBLEM:
      return <CircleXIcon aria-label={t("marks.problem")} className="text-error" role="img" />;
    default:
      return <TriangleAlertIcon aria-label={t("marks.unchecked")} className="text-warning-text" role="img" />;
  }
}

type ProjectTabsProps = {
  gate: GateRun["status"] | null;
  schedule: ScheduleMark | null;
};

/** The list of the page's tabs; it belongs inside `Tabs`. */
export function ProjectTabs({ gate, schedule }: ProjectTabsProps) {
  const { t } = useTranslation("projects");

  return (
    <TabsList className="border-border w-full justify-start overflow-x-auto overflow-y-hidden border-b" variant="line">
      {PROJECT_TABS.map((tab) => (
        <TabsTrigger className="flex-none" key={tab} value={tab}>
          {t(`tabs.${tab}`)}
          {tab === "gate" && gate ? <GateMark status={gate} /> : null}
          {tab === "schedule" && schedule ? <ScheduleStateMark mark={schedule} /> : null}
        </TabsTrigger>
      ))}
    </TabsList>
  );
}
