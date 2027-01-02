import { Button, FieldError, FieldGroup } from "@szum-tech/design-system";
import { cn } from "@szum-tech/design-system/utils";
import type { Profile } from "@szumworks/shared/schemas/profile";
import type { ProjectInput, ScanResult } from "@szumworks/shared/schemas/project";
import { PlusIcon, Trash2Icon } from "lucide-react";
import * as React from "react";
import { type Control, useFieldArray, useFormState, useWatch } from "react-hook-form";
import { useTranslation } from "react-i18next";

import { FormTextAreaField, FormTextField } from "~/components/ui/form-fields";
import { SelectField } from "~/components/ui/select-field";
import { emptyModule, type ProjectValues } from "../schemas/project-form-values";
import { VariablesField } from "./list-fields";
import { ModuleInputs } from "./module-fields";

type FormControl = Control<ProjectValues, unknown, ProjectInput>;

function Commands({ text }: { text: string }) {
  const { t } = useTranslation("projects");
  const commands = text.split("\n").filter((line) => line.trim() !== "");

  return commands.length > 0 ? (
    <span className="flex flex-col items-start gap-1">
      {commands.map((command) => (
        <code className="text-code break-all" key={command}>
          {command}
        </code>
      ))}
    </span>
  ) : (
    <span className="text-mute">{t("config.noCommands")}</span>
  );
}

type RowProps = {
  title: string;
  /** What is said under the title. */
  details: Array<React.ReactNode>;
  summary: React.ReactNode;
  open: boolean;
  onToggle(): void;
  children: React.ReactNode;
};

/** One part of the proposal: its value, and its fields once asked for. */
function ProposalRow({ title, details, summary, open, onToggle, children }: RowProps) {
  const { t } = useTranslation("projects");

  return (
    <li className="border-border flex flex-col gap-3 border-t py-3">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-6 gap-y-1 lg:grid-cols-[14rem_minmax(0,1fr)_auto]">
        <div className="flex min-w-0 flex-col">
          <span className="text-body-default font-medium wrap-anywhere">{title}</span>
          {details}
        </div>
        <div className={cn("min-w-0 max-lg:order-last max-lg:col-span-2", open && "invisible max-lg:hidden")}>
          {summary}
        </div>
        <Button
          aria-expanded={open}
          aria-label={open ? t("add.doneRow", { name: title }) : t("add.changeRow", { name: title })}
          onClick={onToggle}
          size="sm"
          type="button"
          variant="ghost"
        >
          {open ? t("add.done") : t("config.change")}
        </Button>
      </div>
      {open ? <div className="border-border rounded border p-4">{children}</div> : null}
    </li>
  );
}

type ModulesStepProps = {
  control: FormControl;
  profiles: Array<Profile>;
  scan: ScanResult;
  /** Another branch is another scan. */
  onBranchChange(branch: string): void;
  branchPending: boolean;
};

/** What the scan proposed, to correct before the project is added. */
export function ModulesStep({ control, profiles, scan, onBranchChange, branchPending }: ModulesStepProps) {
  const { t } = useTranslation(["projects", "common"]);
  const modules = useFieldArray({ control, name: "modules" });
  const { errors } = useFormState({ control });
  const values = useWatch({ control });
  const [opened, setOpened] = React.useState<ReadonlySet<string>>(new Set());

  function toggle(key: string): void {
    setOpened((before) => {
      const next = new Set(before);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  }

  /** A row with an error stays open, so the error can be seen. */
  function row(key: string, error: unknown) {
    return { onToggle: () => toggle(key), open: opened.has(key) || Boolean(error) };
  }

  const variables = (values.env ?? "").split("\n").filter((line) => line.trim() !== "").length;
  const envOpen = opened.has("env") || Boolean(errors.env);

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <p className="wrap-anywhere">
        {t("add.proposal", { commit: scan.commit.slice(0, 7), count: scan.input.modules.length, ref: scan.ref })}
        {scan.remoteUrl ? "" : ` ${t("add.noOrigin")}`}
      </p>
      <div className="grid gap-4 md:grid-cols-2">
        <FormTextField control={control} label={t("form.name")} name="name" />
        <SelectField
          disabled={branchPending}
          label={t("form.mainBranch")}
          onValueChange={onBranchChange}
          options={scan.branches.map((branch) => ({ label: branch, value: branch }))}
          value={scan.input.mainBranch}
        />
      </div>

      <ul className="flex flex-col">
        <ProposalRow
          {...row("prepare", errors.prepareCommand)}
          details={[
            <span className="text-mute" key="about">
              {t("add.prepareAbout")}
            </span>
          ]}
          summary={<Commands text={values.prepareCommand ?? ""} />}
          title={t("config.prepare")}
        >
          <FormTextField
            control={control}
            description={t("form.prepareHint")}
            label={t("form.prepare")}
            name="prepareCommand"
          />
        </ProposalRow>
        <ProposalRow
          {...row("gate", errors.gateCommands)}
          details={[
            <span className="text-mute" key="about">
              {t("add.gateAbout")}
            </span>
          ]}
          summary={<Commands text={values.gateCommands ?? ""} />}
          title={t("add.gateTitle")}
        >
          <FormTextAreaField
            control={control}
            description={t("form.gateHint")}
            label={t("form.gate")}
            name="gateCommands"
          />
        </ProposalRow>
        {modules.fields.map((item, index) => {
          const module = values.modules?.[index];
          return (
            <ProposalRow
              {...row(item.id, errors.modules?.[index])}
              details={[module?.path === "." ? t("gate.wholeRepository") : module?.path, module?.technology].map(
                (detail, at) => (
                  <span
                    className={at === 0 ? "font-code text-body-sm text-muted-foreground break-all" : "text-mute"}
                    // biome-ignore lint/suspicious/noArrayIndexKey: the path and the technology, always in this order
                    key={at}
                  >
                    {detail}
                  </span>
                )
              )}
              key={item.id}
              summary={<Commands text={module?.gateCommands ?? ""} />}
              title={module?.name || t("module.new")}
            >
              <FieldGroup>
                <ModuleInputs control={control} index={index} profiles={profiles} />
                {modules.fields.length > 1 ? (
                  <Button
                    className="self-start"
                    onClick={() => modules.remove(index)}
                    size="sm"
                    startIcon={<Trash2Icon />}
                    type="button"
                    variant="ghost"
                  >
                    {t("module.remove", { name: module?.name ?? "" })}
                  </Button>
                ) : null}
              </FieldGroup>
            </ProposalRow>
          );
        })}
        <ProposalRow
          {...row("start", errors.startCommand ?? errors.startUrl)}
          details={[
            <span className="text-mute" key="about">
              {t("add.startAbout")}
            </span>
          ]}
          summary={<Commands text={values.startCommand ?? ""} />}
          title={t("config.start")}
        >
          <FieldGroup>
            <FormTextField
              control={control}
              description={t("form.startHint")}
              label={t("form.start")}
              name="startCommand"
            />
            <FormTextField
              control={control}
              description={t("form.startUrlHint")}
              label={t("form.startUrl")}
              name="startUrl"
            />
          </FieldGroup>
        </ProposalRow>
      </ul>

      <FieldError errors={[errors.modules?.root]} />
      <div className="flex flex-wrap gap-2">
        <Button
          onClick={() => {
            modules.append(emptyModule(), { shouldFocus: false });
          }}
          startIcon={<PlusIcon />}
          type="button"
          variant="outline"
        >
          {t("form.addModule")}
        </Button>
        <Button aria-expanded={envOpen} onClick={() => toggle("env")} type="button" variant="ghost">
          {t("add.variables", { count: variables })}
        </Button>
      </div>
      {envOpen ? <VariablesField control={control} /> : null}
    </div>
  );
}
