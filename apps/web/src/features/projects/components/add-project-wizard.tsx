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
  StepperContent
} from "@szum-tech/design-system";
import { useIsMobile } from "@szum-tech/design-system/hooks";
import { ServiceError } from "@szumworks/shared/lib/service-error";
import type { ProjectInput, ScanResult } from "@szumworks/shared/schemas/project";
import { InfoIcon } from "lucide-react";
import * as React from "react";
import { Controller, useForm, useFormState, useWatch } from "react-hook-form";
import { useTranslation } from "react-i18next";

import { SaveError } from "~/components/ui/save-error";
import { LINE_ORDER } from "../constants/lines";
import { STEPS, type Step } from "../constants/wizard-steps";
import { type ProjectValues, projectResolver, toValues } from "../schemas/project-form-values";
import { lineMode } from "../utils/line-mode";
import { repositoryQuery } from "../utils/repository-query";
import { useLastSignal } from "../utils/use-last-signal";
import { LineFields } from "./line-fields";
import { ModulesStep } from "./wizard-modules-step";
import { type ProjectsFolderState, RepositoryStep } from "./wizard-repository-step";
import { WizardStepList } from "./wizard-step-list";
import { WizardSubmitButton } from "./wizard-submit-button";

type AddProjectWizardProps = {
  folder: ProjectsFolderState;
  onScan(request: { path: string; branch?: string; signal: AbortSignal }): Promise<ScanResult>;
  /** Clones into `targetPath` and scans the clone. */
  onClone(request: { url: string; targetPath: string; signal: AbortSignal }): Promise<ScanResult>;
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

export function AddProjectWizard({ folder, onScan, onClone, onAdd, onChooseFolder, onClose }: AddProjectWizardProps) {
  const { t } = useTranslation(["projects", "common"]);
  const isMobile = useIsMobile();
  const [step, setStep] = React.useState<Step>("repository");
  const [query, setQuery] = React.useState("");
  /** `null` while the user has not typed one, so it follows the address. */
  const [typedTarget, setTypedTarget] = React.useState<string | null>(null);
  const [scanned, setScanned] = React.useState<Scanned | null>(null);
  const [scanning, setScanning] = React.useState<string | null>(null);
  const [failure, setFailure] = React.useState<Failure | null>(null);
  const search = React.useRef<HTMLInputElement>(null);
  /** The branch being read, while it is not yet the one shown. */
  const [branch, setBranch] = React.useState<string | null>(null);
  const { start } = useLastSignal();
  const { control, handleSubmit, reset, getValues, setError, clearErrors, trigger } = useForm<
    ProjectValues,
    unknown,
    ProjectInput
  >({ resolver: projectResolver });
  const { errors, isSubmitting } = useFormState({ control });
  const lines = useWatch({ control, name: "lines" });
  const modules = useWatch({ control, name: "modules" });
  const gate = useWatch({ control, name: "gateCommands" });

  const parsed = repositoryQuery(query);
  const main = folder.data?.missing ? undefined : folder.data?.folder?.label;
  const target = typedTarget ?? (parsed.kind === "github" && main ? `${main}/${parsed.name}` : "");
  /** The scan shown is of what the field still names, so it can be gone on with. */
  const current = scanned !== null && scanned.source === query;

  async function read(
    source: string,
    scan: (signal: AbortSignal) => Promise<ScanResult>,
    keep: boolean,
    existing: string | null
  ) {
    const signal = start();
    setFailure(null);
    setScanning(source);
    try {
      const result = await scan(signal);
      if (signal.aborted) return;
      const before = keep ? getValues() : null;
      reset(toValues(result.input));
      /** Another branch of the same repository: what was decided about the project itself stays. */
      if (before)
        reset({ ...toValues(result.input), lines: before.lines, name: before.name }, { keepDefaultValues: true });
      setScanned({ result, source });
      setQuery(source);
      setStep("modules");
    } catch (error) {
      if (signal.aborted) return;
      const inTheWay = error instanceof ServiceError && error.isAlreadyExists ? existing : null;
      setFailure({ existing: inTheWay, message: message(error) });
    } finally {
      if (!signal.aborted) {
        setScanning(null);
        setBranch(null);
      }
    }
  }

  function scanPath(path: string): void {
    void read(path, (signal) => onScan({ path, signal }), false, null);
  }

  function scanBranch(next: string): void {
    if (!scanned) return;
    const { path } = scanned.result.input;
    setBranch(next);
    void read(scanned.source, (signal) => onScan({ branch: next, path, signal }), true, null);
  }

  async function add(input: ProjectInput): Promise<void> {
    try {
      /** A variable the scan only named is not set: an empty value would stand in for the default of the command. */
      const env = Object.fromEntries(Object.entries(input.env).filter(([, value]) => value !== ""));
      await onAdd({ ...input, env });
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
        return void read(target, (signal) => onClone({ signal, targetPath: target, url: parsed.url }), false, target);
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
  return (
    /* Closing while the project is being added would leave its page to open over whatever came next. */
    <Dialog onOpenChange={(open) => (open || isSubmitting ? undefined : onClose())} open>
      {/* A click beside the dialog would drop what was chosen. */}
      <DialogContent
        className="max-h-svh gap-0 overflow-auto p-0"
        onInteractOutside={(event) => event.preventDefault()}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          search.current?.focus();
        }}
        width="5xl"
      >
        <DialogHeader className="border-border border-b px-6 py-5">
          <DialogTitle className="text-heading-h3">{t("common:addProject")}</DialogTitle>
          <DialogDescription className="sr-only">{t("add.description")}</DialogDescription>
        </DialogHeader>
        <form className="flex min-w-0 flex-col" noValidate onSubmit={(event) => void submit(event)}>
          <Stepper
            className="min-w-0 gap-0"
            nonInteractive
            orientation={isMobile ? "horizontal" : "vertical"}
            value={step}
          >
            <WizardStepList
              gate={gate}
              lines={lines}
              modules={modules}
              repository={scanned?.source ?? scanning}
              scanned={scanned !== null}
              step={step}
            />
            {STEPS.map((value) => (
              <StepperContent
                /* `StepperContent` is `flex-1`, which in the column of a phone overrides the height: no scrolling. */
                className="h-[min(28rem,55vh)] min-w-0 flex-none overflow-y-auto p-6 md:flex-1"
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
                      searchRef={search}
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
                      branch={branch ?? scanned.result.input.mainBranch}
                      control={control}
                      onScan={scanBranch}
                      scan={scanned.result}
                      scanning={scanning}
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
          <DialogFooter className="mx-0 mb-0 px-6 sm:justify-between">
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
              <WizardSubmitButton
                adding={isSubmitting}
                kind={parsed.kind}
                scanned={current}
                scanning={scanning !== null}
                step={step}
                target={target}
              />
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
