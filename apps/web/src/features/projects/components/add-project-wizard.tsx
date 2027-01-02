import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Stepper,
  StepperContent,
  StepperDescription,
  StepperIndicator,
  StepperItem,
  StepperList,
  StepperSeparator,
  StepperTitle,
  StepperTrigger
} from "@szum-tech/design-system";
import { useIsMobile } from "@szum-tech/design-system/hooks";
import { ServiceError } from "@szumworks/shared/lib/service-error";
import type { Profile } from "@szumworks/shared/schemas/profile";
import type { ProjectInput, ScanResult } from "@szumworks/shared/schemas/project";
import { InfoIcon } from "lucide-react";
import * as React from "react";
import { Controller, useForm, useFormState, useWatch } from "react-hook-form";
import { useTranslation } from "react-i18next";

import { SaveError } from "~/components/ui/save-error";
import { LINE_ORDER } from "../constants/lines";
import { type ProjectValues, projectResolver, toValues } from "../schemas/project-form-values";
import { lineMode } from "../utils/line-mode";
import { repositoryQuery } from "../utils/repository-query";
import { LineFields } from "./line-fields";
import { ModulesStep } from "./wizard-modules-step";
import { type ProjectsFolderState, RepositoryStep } from "./wizard-repository-step";

const STEPS = ["repository", "modules", "lines"] as const;

type Step = (typeof STEPS)[number];

type AddProjectWizardProps = {
  folder: ProjectsFolderState;
  profiles: Array<Profile>;
  onScan(path: string, branch?: string): Promise<ScanResult>;
  /** Clones into `targetPath` and scans the clone. */
  onClone(url: string, targetPath: string): Promise<ScanResult>;
  onAdd(input: ProjectInput): Promise<unknown>;
  onChooseFolder(path: string): Promise<unknown>;
  onClose(): void;
};

/** What the scan read, and what the search field held then. */
type Scanned = { result: ScanResult; source: string };

type Failure = {
  message: string /** A folder that is in the way of a clone, and can be scanned. */;
  existing: string | null;
};

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function AddProjectWizard({
  folder,
  profiles,
  onScan,
  onClone,
  onAdd,
  onChooseFolder,
  onClose
}: AddProjectWizardProps) {
  const { t } = useTranslation(["projects", "common"]);
  const isMobile = useIsMobile();
  const [step, setStep] = React.useState<Step>("repository");
  const [query, setQuery] = React.useState("");
  /** `null` while the user has not typed one, so it follows the address. */
  const [typedTarget, setTypedTarget] = React.useState<string | null>(null);
  const [scanned, setScanned] = React.useState<Scanned | null>(null);
  const [scanning, setScanning] = React.useState<string | null>(null);
  const [failure, setFailure] = React.useState<Failure | null>(null);
  /** Only the last scan asked for counts. */
  const attempt = React.useRef(0);
  const { control, handleSubmit, reset, getValues, setError, clearErrors, trigger } = useForm<
    ProjectValues,
    unknown,
    ProjectInput
  >({ resolver: projectResolver });
  const { errors, isSubmitting } = useFormState({ control });
  const lines = useWatch({ control, name: "lines" });
  const modules = useWatch({ control, name: "modules" });

  const parsed = repositoryQuery(query);
  const main = folder.data?.missing ? undefined : folder.data?.folder?.label;
  const target = typedTarget ?? (parsed.kind === "github" && main ? `${main}/${parsed.name}` : "");
  /** The scan shown is of what the field still names, so it can be gone on with. */
  const current = scanned !== null && scanned.source === query;

  async function read(source: string, scan: () => Promise<ScanResult>, keep: boolean, existing: string | null) {
    attempt.current += 1;
    const own = attempt.current;
    setFailure(null);
    setScanning(source);
    try {
      const result = await scan();
      if (own !== attempt.current) return;
      const before = keep ? getValues() : null;
      reset(toValues(result.input));
      /** Another branch of the same repository: what was decided about the project itself stays. */
      if (before)
        reset({ ...toValues(result.input), lines: before.lines, name: before.name }, { keepDefaultValues: true });
      setScanned({ result, source });
      setQuery(source);
      setStep("modules");
    } catch (error) {
      if (own !== attempt.current) return;
      const inTheWay = error instanceof ServiceError && error.isAlreadyExists ? existing : null;
      setFailure({ existing: inTheWay, message: message(error) });
    } finally {
      if (own === attempt.current) setScanning(null);
    }
  }

  function scanPath(path: string): void {
    void read(path, () => onScan(path), false, null);
  }

  async function add(input: ProjectInput): Promise<void> {
    try {
      await onAdd(input);
    } catch (error) {
      setError("root.server", { message: message(error) });
    }
  }

  async function submit(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    clearErrors("root.server");
    if (step === "repository") {
      if (current) return setStep("modules");
      if (parsed.kind === "github" && target) {
        /** The clone is a folder from then on: going back must not clone again. */
        return void read(target, () => onClone(parsed.url, target), false, target);
      }
      if (parsed.kind === "path") scanPath(parsed.path);
      return;
    }
    if (step === "modules") {
      if (await trigger()) setStep("lines");
      return;
    }
    await handleSubmit(add, () => setStep("modules"))();
  }

  const active = lines ? LINE_ORDER.filter((kind) => lineMode(lines[kind]) !== "off").length : 0;
  const commands = (modules ?? []).flatMap((module) =>
    module.gateCommands.split("\n").filter((line) => line.trim() !== "")
  ).length;
  const summaries: Record<Step, string | null> = {
    lines:
      step === "lines"
        ? active === 0
          ? t("add.allOff")
          : t("add.linesOn", { count: active, total: LINE_ORDER.length })
        : null,
    modules:
      scanned && step !== "repository"
        ? [
            t("add.summaryModules", { count: modules?.length ?? 0 }),
            t("add.summaryCommands", { count: commands })
          ].join(", ")
        : null,
    repository: scanned?.source ?? scanning
  };
  const titles: Record<Step, string> = {
    lines: t("lines.title"),
    modules: t("add.modules"),
    repository: t("add.repository")
  };

  function primary(): React.ReactNode {
    if (step === "modules") return <Button type="submit">{t("add.next")}</Button>;
    if (step === "lines") {
      return (
        <Button loading={isSubmitting} type="submit">
          {t("add.submit")}
        </Button>
      );
    }
    if (current) return <Button type="submit">{t("add.next")}</Button>;
    const clones = parsed.kind === "github";
    return (
      <Button disabled={clones ? !target : parsed.kind !== "path"} loading={scanning !== null} type="submit">
        {scanning !== null ? t("add.scanning") : clones ? t("add.cloneAndScan") : t("add.scan")}
      </Button>
    );
  }

  return (
    /* Closing while the project is being added would leave its page to open over whatever came next. */
    <Dialog onOpenChange={(open) => (open || isSubmitting ? undefined : onClose())} open>
      {/* A click beside the dialog would drop what was chosen. */}
      <DialogContent
        className="max-h-svh overflow-auto"
        onInteractOutside={(event) => event.preventDefault()}
        width="5xl"
      >
        <DialogHeader>
          <DialogTitle className="text-heading-h3">{t("common:addProject")}</DialogTitle>
          <DialogDescription className="sr-only">{t("add.description")}</DialogDescription>
        </DialogHeader>
        <form className="flex min-w-0 flex-col gap-4" noValidate onSubmit={(event) => void submit(event)}>
          <Stepper
            className="min-w-0 gap-4 md:gap-6"
            nonInteractive
            orientation={isMobile ? "horizontal" : "vertical"}
            value={step}
          >
            <StepperList className="md:w-52 md:shrink-0 md:self-start">
              {STEPS.map((value) => (
                <StepperItem key={value} value={value}>
                  <StepperTrigger className="md:not-last:pb-6">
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
            {STEPS.map((value) => (
              <StepperContent
                /* `StepperContent` is `flex-1`, which in the column of a phone overrides the height: no scrolling. */
                className="h-[min(28rem,55vh)] min-w-0 flex-none overflow-y-auto p-1 md:flex-1"
                key={value}
                value={value}
              >
                {value !== step ? null : step === "repository" ? (
                  <div className="flex flex-col gap-3">
                    <RepositoryStep
                      folder={folder}
                      onChooseFolder={onChooseFolder}
                      onQueryChange={(next) => {
                        setQuery(next);
                        setTypedTarget(null);
                        setFailure(null);
                      }}
                      onTargetChange={setTypedTarget}
                      query={query}
                      scanning={scanning}
                      target={target}
                    />
                    <SaveError messages={[failure?.message]} title={t("add.scanFailed")} />
                    {failure?.existing ? (
                      <Button
                        className="self-start"
                        onClick={() => scanPath(failure.existing ?? "")}
                        type="button"
                        variant="outline"
                      >
                        {t("add.scanExisting")}
                      </Button>
                    ) : null}
                  </div>
                ) : step === "modules" && scanned ? (
                  <div className="flex flex-col gap-3">
                    <ModulesStep
                      branchPending={scanning !== null}
                      control={control}
                      onBranchChange={(branch) =>
                        void read(scanned.source, () => onScan(scanned.result.input.path, branch), true, null)
                      }
                      profiles={profiles}
                      scan={scanned.result}
                    />
                    <SaveError messages={[failure?.message]} title={t("add.scanFailed")} />
                  </div>
                ) : (
                  <div className="flex flex-col gap-4">
                    <p>{t("add.linesHint")}</p>
                    <Controller
                      control={control}
                      name="lines"
                      render={({ field }) => <LineFields lines={field.value} onChange={field.onChange} />}
                    />
                    {active === 0 ? (
                      <Alert>
                        <InfoIcon />
                        <AlertTitle>{t("add.noLinesTitle")}</AlertTitle>
                        <AlertDescription>{t("add.noLinesHint")}</AlertDescription>
                      </Alert>
                    ) : null}
                    <SaveError messages={[errors.root?.server?.message]} title={t("common:notSaved")} />
                  </div>
                )}
              </StepperContent>
            ))}
          </Stepper>
          <DialogFooter className="sm:justify-between">
            <Button disabled={isSubmitting} onClick={onClose} type="button" variant="ghost">
              {t("common:cancel")}
            </Button>
            <div className="flex flex-col-reverse gap-2 sm:flex-row">
              {step === "repository" ? null : (
                <Button
                  disabled={isSubmitting}
                  onClick={() => setStep(step === "lines" ? "modules" : "repository")}
                  type="button"
                  variant="outline"
                >
                  {t("add.back")}
                </Button>
              )}
              {primary()}
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
