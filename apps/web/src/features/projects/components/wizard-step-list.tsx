import {
  StepperDescription,
  StepperIndicator,
  StepperItem,
  StepperList,
  StepperSeparator,
  StepperTitle,
  StepperTrigger
} from "@szum-tech/design-system";
import { useTranslation } from "react-i18next";

import { LINE_ORDER } from "../constants/lines";
import { STEPS, type Step } from "../constants/wizard-steps";
import type { ProjectValues } from "../schemas/project-form-values";
import { lineMode } from "../utils/line-mode";

type WizardStepListProps = {
  step: Step;
  /** The repository that was scanned or is being read. */
  repository: string | null;
  scanned: boolean;
  /** Of the whole repository. */
  gate: string | undefined;
  modules: ProjectValues["modules"] | undefined;
  lines: ProjectValues["lines"] | undefined;
};

/** The steps of the wizard, each with what was decided in it. */
export function WizardStepList({ step, repository, scanned, gate = "", modules = [], lines }: WizardStepListProps) {
  const { t } = useTranslation("projects");
  const active = lines ? LINE_ORDER.filter((kind) => lineMode(lines[kind]) !== "off").length : 0;
  const commands = [gate, ...modules.map((module) => module.gateCommands)]
    .join("\n")
    .split("\n")
    .filter((line) => line.trim() !== "").length;

  const summaries: Record<Step, string | null> = {
    lines:
      step === "lines"
        ? active === 0
          ? t("add.allOff")
          : t("add.linesOn", { count: active, total: LINE_ORDER.length })
        : null,
    modules:
      scanned && step !== "repository"
        ? [t("add.summaryModules", { count: modules.length }), t("add.summaryCommands", { count: commands })].join(", ")
        : null,
    repository
  };
  const titles: Record<Step, string> = {
    lines: t("lines.title"),
    modules: t("add.modules"),
    repository: t("add.repository")
  };

  return (
    <StepperList className="border-border max-md:border-b max-md:p-4 md:h-auto md:w-60 md:shrink-0 md:justify-start md:border-e md:p-6">
      {STEPS.map((value) => (
        <StepperItem className="md:h-auto! md:flex-none!" key={value} value={value}>
          <StepperTrigger className="md:not-last:pb-8">
            <StepperIndicator />
            <div className="flex min-w-0 flex-col items-start gap-0.5 text-left max-md:sr-only">
              <StepperTitle>{titles[value]}</StepperTitle>
              {summaries[value] ? (
                <StepperDescription className="break-all">{summaries[value]}</StepperDescription>
              ) : null}
            </div>
          </StepperTrigger>
          <StepperSeparator className="md:absolute md:inset-y-0 md:top-5 md:left-3.5 md:-z-10 md:-order-1 md:h-full md:-translate-x-1/2" />
        </StepperItem>
      ))}
    </StepperList>
  );
}
