import { Button, Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@szum-tech/design-system";
import type { Check } from "@szumworks/shared/schemas/check";
import type { Project } from "@szumworks/shared/schemas/project";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";

import { Section } from "~/components/ui/section";
import { Stat, Stats } from "~/components/ui/stats";
import { QueueLink } from "~/features/work";
import { formatPlanned } from "~/utils/format-when";
import { guardOverview, type Idle } from "../utils/guard-overview";
import { GuardProblems } from "./guard-problems";
import { GuardResults } from "./guard-results";

type IdleLinkProps = {
  idle: Idle;
};

/** Leads to where what is missing is switched on. The rest of the props come from the button it stands in. */
function IdleLink({ idle, ...props }: IdleLinkProps) {
  const { t } = useTranslation(["guard", "common"]);

  switch (idle) {
    case "no-projects":
      return (
        <Link {...props} to="/projects/new">
          {t("common:addProject")}
        </Link>
      );
    case "projects-off":
      return (
        <Link {...props} search={{ tab: "config" }} to="/team/foreman">
          {t("idle.switchProject")}
        </Link>
      );
    default:
      return (
        <Link {...props} search={{ tab: "config" }} to="/team/guard">
          {t("idle.switchGuard")}
        </Link>
      );
  }
}

type GuardOverviewProps = {
  checks: Array<Check>;
  projects: Array<Project>;
  now: Date;
};

/** What the checks found and how every project stands. Nothing is changed here. */
export function GuardOverview({ checks, projects, now }: GuardOverviewProps) {
  const { t } = useTranslation("guard");
  const { guarded, idle, nextRunAt, problems, queued } = guardOverview(projects, checks);

  if (idle) {
    return (
      <Empty className="border border-dashed">
        <EmptyHeader>
          <EmptyTitle>{t("idle.title")}</EmptyTitle>
          <EmptyDescription>{t(`idle.${idle}`)}</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button asChild>
            <IdleLink idle={idle} />
          </Button>
        </EmptyContent>
      </Empty>
    );
  }

  return (
    <>
      <Stats>
        <Stat label={t("guarded")} value={t("partOf", { part: guarded.length, total: projects.length })} />
        <Stat label={t("problems")} value={problems.length} />
        <Stat label={t("queued")} value={queued}>
          <QueueLink />
        </Stat>
        <Stat label={t("next")} value={nextRunAt ? formatPlanned(nextRunAt, now) : "–"} />
      </Stats>
      <Section title={t("problems")}>
        <GuardProblems problems={problems} />
      </Section>
      <Section title={t("results")}>
        <GuardResults now={now} projects={guarded} />
      </Section>
    </>
  );
}
