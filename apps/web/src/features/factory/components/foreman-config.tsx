import { toast } from "@szum-tech/design-system";
import type { FactoryState } from "@szumworks/shared/schemas/factory";
import type { Project } from "@szumworks/shared/schemas/project";
import type { Routine } from "@szumworks/shared/schemas/routine";
import { useTranslation } from "react-i18next";
import { useContainer, useSaveContainer } from "~/features/autonomy";

import { useSaveFactoryLimits } from "../mutations/use-save-factory-limits";
import { useSwitchProject } from "../mutations/use-switch-project";
import { ContainerForm, ContainerLoading } from "./container-form";
import { ForemanProjects } from "./foreman-projects";
import { LimitsForm } from "./limits-form";

type ForemanConfigProps = {
  factory: FactoryState;
  projects: Array<Project>;
  routines: Array<Routine>;
};

/** All that only the foreman uses. */
export function ForemanConfig({ factory, projects, routines }: ForemanConfigProps) {
  const { t } = useTranslation("factory");
  const container = useContainer();
  const saveLimits = useSaveFactoryLimits({ onSaved: () => void toast.success(t("limits.saved")) });
  const saveContainer = useSaveContainer({ onSaved: () => void toast.success(t("container.saved")) });

  const switchProject = useSwitchProject();

  return (
    <>
      <LimitsForm
        limits={factory.limits}
        onSave={saveLimits.mutateAsync}
        suggestedBudgetUsd={factory.suggestedBudgetUsd}
      />
      <ForemanProjects
        onSwitch={(project, enabled) => switchProject.mutate({ enabled, project })}
        projects={projects}
        routines={routines}
        switchingId={switchProject.isPending ? switchProject.variables.project.id : null}
      />
      {container.data ? (
        <ContainerForm onSave={saveContainer.mutateAsync} state={container.data} />
      ) : (
        <ContainerLoading error={container.error} />
      )}
    </>
  );
}
