import { Empty, EmptyDescription, EmptyHeader, EmptyTitle, Table, TableBody } from "@szum-tech/design-system";
import type { Project } from "@szumworks/shared/schemas/project";
import type { Routine } from "@szumworks/shared/schemas/routine";
import type { Member } from "@szumworks/shared/schemas/team";
import { Link } from "@tanstack/react-router";
import { Trans, useTranslation } from "react-i18next";
import { useFactory, useRoutines } from "~/features/factory";
import { useProjects } from "~/features/projects";
import { useTeams } from "~/features/team";
import { live, REFRESH_MS } from "~/lib/query-client";
import { CheckRow } from "../components/check-row";
import { ChangeRoutinesLink, RoutinesTable } from "../components/routines-table";
import { ScheduleHeader } from "../components/schedule-header";
import { useCheckAction } from "../mutations/use-check-action";
import { useRoutineActions } from "../mutations/use-routine-actions";
import { useWatchedChecks } from "../queries/use-watched-checks";

type RoutinesProps = {
  project: Project;
  routines: Array<Routine>;
  members: Array<Member>;
};

function Routines({ project, routines, members }: RoutinesProps) {
  const actions = useRoutineActions(project.id);

  return (
    <RoutinesTable
      members={members}
      onAddHunter={actions.addHunter}
      onRun={actions.run}
      pending={actions.pending}
      project={project}
      routines={routines}
    />
  );
}

export function SchedulePage() {
  const { t } = useTranslation(["schedule", "common"]);
  const checks = useWatchedChecks();
  const projects = useProjects(live(REFRESH_MS));
  const routines = useRoutines(live(REFRESH_MS));
  const { enabled: factoryEnabled } = useFactory(live(REFRESH_MS));
  const members = useTeams(projects);
  const apply = useCheckAction();

  return (
    <>
      <h1 className="text-heading-h1">{t("title")}</h1>
      {projects.length === 0 ? (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyTitle>{t("common:noProjects")}</EmptyTitle>
            <EmptyDescription>{t("emptyHint")}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        projects.map((project) => (
          <section className="flex flex-col gap-3" key={project.id}>
            <h2 className="text-heading-h3">{project.name}</h2>
            {project.enabled ? null : <p className="text-mute">{t("projectOff")}</p>}
            <Table>
              <ScheduleHeader columns={[t("check"), t("enabled"), t("frequency"), t("lastRun"), t("result")]} />
              <TableBody>
                {checks
                  .filter((check) => check.projectId === project.id)
                  .map((check) => (
                    <CheckRow
                      check={check}
                      key={check.kind}
                      onConfigure={(settings) => apply.mutate({ check, settings, type: "configure" })}
                      onRun={() => apply.mutate({ check, type: "run" })}
                      projectName={project.name}
                    />
                  ))}
              </TableBody>
            </Table>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-heading-h4">{t("routinesTitle")}</h3>
              <ChangeRoutinesLink project={project} />
            </div>
            {project.enabled && !factoryEnabled ? (
              <p className="text-mute">
                <Trans
                  components={{
                    foremanLink: <Link className="text-primary-text hover:underline" to="/team/foreman" />
                  }}
                  i18nKey="factoryOff"
                  t={t}
                />
              </p>
            ) : null}
            <Routines
              members={members.filter((member) => member.projectId === project.id)}
              project={project}
              routines={routines.filter((routine) => routine.projectId === project.id)}
            />
          </section>
        ))
      )}
    </>
  );
}
