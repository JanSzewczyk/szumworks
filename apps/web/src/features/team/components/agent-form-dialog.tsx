import { zodResolver } from "@hookform/resolvers/zod";
import type { AgentCatalog } from "@szumworks/shared/schemas/agent-catalog";
import type {
  Limits,
  MemberBase,
  MemberOverrides,
  MemberSettings,
  TemplateInput
} from "@szumworks/shared/schemas/team";
import { CatalogKind } from "@szumworks/shared/types/agent-catalog";
import { BaseKind } from "@szumworks/shared/types/team";
import { suggestNames } from "@szumworks/shared/utils/agent-catalog";
import * as React from "react";
import { flushSync } from "react-dom";
import { useController, useForm, useFormState } from "react-hook-form";
import { useTranslation } from "react-i18next";

import { FormDialog, FormDialogBody } from "~/components/ui/form-dialog";
import { SaveError } from "~/components/ui/save-error";
import { TextField } from "~/components/ui/text-fields";
import { AgentFormSchema, type AgentFormValues } from "../schemas/agent-form";
import { agentInput, agentValues, isChanged, newAgent } from "../utils/agent-input";
import { AgentBaseField } from "./agent-base-field";
import { AgentFields } from "./agent-fields";
import { AgentSource, isFromCatalog } from "./agent-source";

export type AgentFormDialogProps = {
  title: string;
  /** What the change does; a new agent has its base there instead. */
  hint?: string;
  submitLabel?: string;
  /** What the agent sets itself; `null` for a new one. */
  agent: MemberOverrides | null;
  /** Of what every project can use. */
  catalog: AgentCatalog;
  /** Whether the base that the agent has now is gone. One kept in a repository is not in this catalog, yet it is there. */
  isBaseMissing?: boolean;
  /** What the agent follows where it sets nothing. */
  limits: Limits;
  /** Bases of the agents that are there already. */
  used: Array<MemberBase>;
  /** Rejects when it was refused, and the dialog shows why. */
  onSave(input: TemplateInput): Promise<unknown>;
  onClose(): Promise<void> | void;
  onReturnFocus(): void;
};

/**
 * An agent in two steps: what it is made from, and how it is set. A new agent starts with the first one, an existing
 * one with the second. What is not from the catalog has nothing to choose, so its settings are in the first step.
 */
export function AgentFormDialog({
  title,
  hint,
  submitLabel,
  agent,
  catalog,
  isBaseMissing = false,
  limits,
  used,
  onSave,
  onClose,
  onReturnFocus
}: AgentFormDialogProps) {
  const { t } = useTranslation(["team", "common"]);
  const isNew = agent === null;
  const { control, getValues, handleSubmit, setError, setFocus, setValue, trigger } = useForm<
    AgentFormValues,
    unknown,
    MemberSettings
  >({
    defaultValues: agentValues(startOf({ kind: BaseKind.AGENT, ref: "" }), limits),
    resolver: zodResolver(AgentFormSchema)
  });
  const { errors, isSubmitted, isSubmitting } = useFormState({ control });
  const {
    field: { ref: baseRef, value: base }
  } = useController({ control, name: "base" });
  const [step, setStep] = React.useState<"settings" | "source">(isNew ? "source" : "settings");
  /** What was chosen or typed in the tabs left behind, so that a look at another one loses nothing. */
  const [refs, setRefs] = React.useState<Partial<Record<BaseKind, string>>>({});
  const [baseBefore, setBaseBefore] = React.useState(base);
  const searchRef = React.useRef<HTMLInputElement>(null);
  const tabRef = React.useRef<HTMLButtonElement>(null);
  const isPicking = step === "source" && isFromCatalog(base.kind);

  /** What the form would hold with nothing changed by the user. */
  function startOf(next: MemberBase): MemberOverrides {
    return agent ?? newAgent(next, catalog);
  }

  function changeBase(next: MemberBase): void {
    const before = agentValues(startOf(getValues("base")), limits);
    const after = agentValues(startOf(next), limits);
    setValue("base", next, { shouldValidate: isSubmitted || errors.base !== undefined });
    /** The name and the model come with the base, until the user sets their own. */
    if (getValues("name") === before.name) setValue("name", after.name);
    if (getValues("model") === before.model) setValue("model", after.model);
  }

  function changeKind(kind: BaseKind): void {
    setRefs({ ...refs, [base.kind]: base.ref });
    changeBase({ kind, ref: refs[kind] ?? "" });
    /** Whether it is required depends on the kind. */
    if (errors.description) void trigger("description");
  }

  function hasChanges(): boolean {
    const values = getValues();
    const command = values.base.kind === BaseKind.COMMAND ? values.base.ref : (refs.command ?? "");
    return isChanged(values, agentValues(startOf(values.base), limits)) || (isNew && command.trim() !== "");
  }

  /** What had the focus is gone with the step before. */
  function showSource(): void {
    flushSync(() => setStep("source"));
    tabRef.current?.focus();
  }

  function showSettings(): void {
    flushSync(() => setStep("settings"));
    setFocus("name");
  }

  async function next(): Promise<void> {
    if (await trigger("base")) showSettings();
    else searchRef.current?.focus();
  }

  async function save(settings: MemberSettings): Promise<void> {
    try {
      await onSave(agentInput(settings, startOf(settings.base), limits));
      await onClose();
    } catch (error) {
      setError("root.server", { message: error instanceof Error ? error.message : String(error) });
    }
  }

  const fields = <AgentFields control={control} setValue={setValue} />;
  const goBack = isNew
    ? showSource
    : () => {
        changeBase(baseBefore);
        showSettings();
      };
  const isMissing = isBaseMissing && base.kind === agent?.base?.kind && base.ref === agent.base.ref;
  const from = t("agentDialog.from", { name: base.ref });

  return (
    <FormDialog
      error={isPicking ? null : <SaveError messages={[errors.root?.server?.message]} title={t("common:notSaved")} />}
      hasChanges={hasChanges}
      hint={hint ?? (step === "source" ? t("agentDialog.source") : from)}
      isHintHidden={hint === undefined && step === "source"}
      isSaving={isSubmitting}
      onBack={isNew === (step === "settings") ? goBack : undefined}
      onClose={() => void onClose()}
      onReturnFocus={onReturnFocus}
      onSubmit={(event) => {
        if (!isPicking) {
          void handleSubmit(save)(event);
          return;
        }
        event.preventDefault();
        void next();
      }}
      submitLabel={isPicking ? t("agentDialog.next") : submitLabel}
      title={title}
      width={step === "source" ? "4xl" : "3xl"}
    >
      {step === "source" ? (
        <AgentSource
          kind={base.kind}
          onKindChange={changeKind}
          picker={{
            entries: catalog.entries.filter((entry) => entry.kind === base.kind),
            error: errors.base,
            onChange: (ref) => changeBase({ kind: base.kind, ref }),
            searchRef,
            unread: catalog.errors.length,
            used: used.filter((item) => item.kind === base.kind).map((item) => item.ref),
            value: base.ref
          }}
          tabRef={tabRef}
        >
          {base.kind === BaseKind.COMMAND ? (
            <TextField
              error={errors.base}
              label={t("command")}
              onValueChange={(ref) => changeBase({ kind: BaseKind.COMMAND, ref })}
              placeholder="npm run generate"
              ref={baseRef}
              value={base.ref}
            />
          ) : null}
          {fields}
        </AgentSource>
      ) : (
        <FormDialogBody>
          {isNew ? null : (
            <AgentBaseField
              base={base}
              onChange={() => {
                setBaseBefore(base);
                showSource();
              }}
              suggestions={
                isMissing
                  ? suggestNames(
                      base.ref,
                      base.kind === BaseKind.SKILL ? CatalogKind.SKILL : CatalogKind.AGENT,
                      catalog.entries
                    )
                  : null
              }
            />
          )}
          {fields}
        </FormDialogBody>
      )}
    </FormDialog>
  );
}
