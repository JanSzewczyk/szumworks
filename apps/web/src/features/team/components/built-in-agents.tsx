import type { FactoryState } from "@szumworks/shared/schemas/factory";
import type { Project } from "@szumworks/shared/schemas/project";
import { HardHatIcon, ShieldCheckIcon } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Section } from "~/components/ui/section";
import type { ForemanWork } from "~/features/factory";
import type { GuardOverview } from "~/features/guard";
import { foremanLine, guardLine } from "../utils/built-in-lines";
import { AgentRow, AgentTable } from "./agent-table";

type BuiltInAgentsProps = {
  factory: Pick<FactoryState, "enabled">;
  work: ForemanWork;
  guard: GuardOverview;
  projects: Array<Project>;
  now: Date;
};

/** The foreman and the guard: always there, with a page of their own. */
export function BuiltInAgents({ factory, work, guard, projects, now }: BuiltInAgentsProps) {
  const { t } = useTranslation(["team", "factory", "guard"]);

  return (
    <Section title={t("builtIns")}>
      <AgentTable isHeaderHidden label={t("builtIns")}>
        <AgentRow
          {...foremanLine(work, factory.enabled)}
          icon={HardHatIcon}
          isBuiltIn
          link={{ to: "/team/foreman" }}
          model={t("noModel")}
          name={t("factory:foreman.title")}
          places={projects.filter((project) => project.enabled).map((project) => project.name)}
          role={t("foremanRole")}
        />
        <AgentRow
          {...guardLine(guard, now)}
          icon={ShieldCheckIcon}
          isBuiltIn
          link={{ to: "/team/guard" }}
          model={t("noModel")}
          name={t("guard:title")}
          places={guard.guarded.map((project) => project.name)}
          role={t("guardRole")}
        />
      </AgentTable>
    </Section>
  );
}
