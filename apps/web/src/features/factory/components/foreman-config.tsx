import { toast } from "@szum-tech/design-system";
import type { FactoryState } from "@szumworks/shared/schemas/factory";
import { useTranslation } from "react-i18next";
import { useContainer, useSaveContainer } from "~/features/autonomy";

import { useSaveFactoryLimits } from "../mutations/use-save-factory-limits";
import { ContainerForm, ContainerLoading } from "./container-form";
import { LimitsForm } from "./limits-form";

type ForemanConfigProps = {
  factory: FactoryState;
};

/** All that only the foreman uses. */
export function ForemanConfig({ factory }: ForemanConfigProps) {
  const { t } = useTranslation("factory");
  const container = useContainer();
  const saveLimits = useSaveFactoryLimits({ onSaved: () => void toast.success(t("limits.saved")) });
  const saveContainer = useSaveContainer({ onSaved: () => void toast.success(t("container.saved")) });

  return (
    <>
      <LimitsForm
        limits={factory.limits}
        onSave={saveLimits.mutateAsync}
        suggestedBudgetUsd={factory.suggestedBudgetUsd}
      />
      {container.data ? (
        <ContainerForm onSave={saveContainer.mutateAsync} state={container.data} />
      ) : (
        <ContainerLoading error={container.error} />
      )}
    </>
  );
}
