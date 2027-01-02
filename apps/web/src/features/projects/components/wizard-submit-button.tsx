import { Button } from "@szum-tech/design-system";
import { useTranslation } from "react-i18next";

import type { Step } from "../constants/wizard-steps";
import type { repositoryQuery } from "../utils/repository-query";

type WizardSubmitButtonProps = {
  step: Step;
  /** The scan shown is of what the search field still names. */
  scanned: boolean;
  kind: ReturnType<typeof repositoryQuery>["kind"];
  target: string;
  scanning: boolean;
  adding: boolean;
};

/** The main button of the wizard, named after what it does next. */
export function WizardSubmitButton({ step, scanned, kind, target, scanning, adding }: WizardSubmitButtonProps) {
  const { t } = useTranslation("projects");

  if (step === "lines") {
    return (
      <Button loading={adding} type="submit">
        {t("add.submit")}
      </Button>
    );
  }
  if (step === "modules" || (scanned && !scanning)) {
    return (
      <Button disabled={scanning} type="submit">
        {t("add.next")}
      </Button>
    );
  }

  const clones = kind === "github";
  return (
    <Button disabled={clones ? !target : kind !== "path"} loading={scanning} type="submit">
      {scanning ? t("add.scanning") : clones ? t("add.cloneAndScan") : t("add.scan")}
    </Button>
  );
}
