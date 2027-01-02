import { Alert, AlertDescription, AlertTitle } from "@szum-tech/design-system";
import type { FactoryState } from "@szumworks/shared/schemas/factory";
import type { Project } from "@szumworks/shared/schemas/project";
import type { Routine } from "@szumworks/shared/schemas/routine";
import type { RunSummary } from "@szumworks/shared/schemas/run";
import type { Task } from "@szumworks/shared/schemas/task";
import { PowerOffIcon } from "lucide-react";
import * as React from "react";
import { useTranslation } from "react-i18next";

import { foremanWork, lastRuns } from "../utils/foreman-work";
import { ActiveRuns } from "./active-runs";
import { ForemanStats } from "./foreman-stats";
import { HeldWork } from "./held-work";
import { LastRuns } from "./last-runs";

type SectionProps = {
  title: string;
  children: React.ReactNode;
};

function Section({ title, children }: SectionProps) {
  const id = React.useId();

  return (
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <h2 className="text-heading-h4" id={id}>
        {title}
      </h2>
      {children}
    </section>
  );
}

type ForemanOverviewProps = {
  factory: FactoryState;
  projects: Array<Project>;
  routines: Array<Routine>;
  runs: Array<RunSummary>;
  tasks: Array<Task>;
  now: Date;
};

/** What the foreman does now, what it cannot start and what has come of its work. Nothing is changed here. */
export function ForemanOverview({ factory, projects, routines, runs, tasks, now }: ForemanOverviewProps) {
  const { t } = useTranslation("factory");
  const { active, free, held, queued } = foremanWork(factory, { routines, runs }, now);
  const last = lastRuns(runs);

  return (
    <>
      {factory.enabled ? null : (
        <Alert>
          <PowerOffIcon />
          <AlertTitle>{t("foreman.offTitle")}</AlertTitle>
          <AlertDescription>{t("foreman.offHint")}</AlertDescription>
        </Alert>
      )}
      <ForemanStats factory={factory} onHold={held.length} queued={queued} />
      {/* Runs under way finish after the factory is switched off too. */}
      {active.length > 0 || free > 0 ? (
        <Section title={t("foreman.now")}>
          <ActiveRuns free={free} runs={active} tasks={tasks} />
        </Section>
      ) : null}
      {factory.enabled ? (
        <Section title={t("foreman.onHold")}>
          <HeldWork held={held} projects={projects} runs={runs} tasks={tasks} />
        </Section>
      ) : null}
      {last.length > 0 ? (
        <Section title={t("foreman.lastRuns")}>
          <LastRuns now={now} runs={last} tasks={tasks} />
        </Section>
      ) : null}
    </>
  );
}
