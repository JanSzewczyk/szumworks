import { Button, Checkbox, Field, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@szum-tech/design-system";
import { MAX_VARIANTS } from "@szumworks/shared/constants/evaluation";
import type { AgentCatalog } from "@szumworks/shared/schemas/agent-catalog";
import { type EvalCase, EvaluationInputSchema } from "@szumworks/shared/schemas/evaluation";
import type { EditedFlow } from "@szumworks/shared/schemas/flow";
import type { Project } from "@szumworks/shared/schemas/project";
import type { Member } from "@szumworks/shared/schemas/team";
import { CaseSet, CaseState } from "@szumworks/shared/types/evaluation";
import { MemberModel } from "@szumworks/shared/types/team";
import { estimateUsd } from "@szumworks/shared/utils/evaluation";
import { useNavigate } from "@tanstack/react-router";
import * as React from "react";
import { Controller, useFieldArray, useForm, useWatch } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { SaveError } from "~/components/ui/save-error";
import { SelectField } from "~/components/ui/select-field";
import { TextField } from "~/components/ui/text-fields";
import { useFlows } from "~/features/flows";
import { useProjects } from "~/features/projects";
import { MODEL_ORDER, useAgentCatalog, useTeams } from "~/features/team";
import { formatUsd } from "~/utils/format";
import { VariantFields } from "../components/variant-fields";
import { useStartEvaluation } from "../mutations/use-start-evaluation";
import { useEvaluations } from "../queries/use-evaluations";
import { NEW_VARIANT, toVariantInput, type VariantValues } from "../utils/evaluation-values";

type Values = {
  budget: string;
  judgeModel: string;
  /** Cases of the set left out of this run. */
  skipped: Array<string>;
  trials: string;
  variants: Array<VariantValues>;
};

type NewEvaluationFormProps = {
  cases: Array<EvalCase>;
  catalog: AgentCatalog;
  flows: ReadonlyArray<EditedFlow>;
  members: Array<Member>;
  projects: Array<Project>;
  projectId: string;
  set: CaseSet;
  onScopeChange(scope: { projectId: string; set: CaseSet }): void;
};

function NewEvaluationForm({
  cases,
  catalog,
  flows,
  members,
  projects,
  projectId,
  set,
  onScopeChange
}: NewEvaluationFormProps) {
  const { t } = useTranslation(["evaluations", "common"]);
  const navigate = useNavigate();
  const { control, handleSubmit } = useForm<Values>({
    defaultValues: { budget: "5", judgeModel: MemberModel.SONNET, skipped: [], trials: "3", variants: [] }
  });
  const variants = useFieldArray({ control, name: "variants" });
  const values = useWatch({ control }) as Values;
  const [invalid, setInvalid] = React.useState<Array<string>>([]);
  const ready = cases.filter(
    (item) => item.projectId === projectId && item.set === set && item.state === CaseState.READY
  );
  const skipped = new Set(values.skipped);
  const chosen = ready.filter((item) => !skipped.has(item.id));
  const trials = Number(values.trials) || 0;

  const start = useStartEvaluation({
    onStarted: (id) => navigate({ params: { evaluationId: id }, to: "/evaluations/$evaluationId" })
  });

  function submit(form: Values): void {
    const { data, error } = EvaluationInputSchema.safeParse({
      budgetUsd: Number(form.budget),
      caseIds: chosen.map((item) => item.id),
      judgeModel: form.judgeModel,
      projectId,
      set,
      trials: Number(form.trials),
      variants: form.variants.map(toVariantInput)
    });
    setInvalid(error ? [...new Set(error.issues.map((issue) => issue.message))] : []);
    if (data) start.mutate(data);
  }

  return (
    <>
      <h1 className="text-heading-h1">{t("new")}</h1>
      <form className="flex max-w-3xl flex-col gap-6" noValidate onSubmit={handleSubmit(submit)}>
        <FieldGroup>
          <div className="grid gap-4 md:grid-cols-2">
            <SelectField
              label={t("form.project")}
              onValueChange={(next) => onScopeChange({ projectId: next, set })}
              options={projects.map((project) => ({ label: project.name, value: project.id }))}
              value={projectId}
            />
            <SelectField
              description={t(`setHints.${set}`)}
              label={t("set")}
              onValueChange={(next) => onScopeChange({ projectId, set: next as CaseSet })}
              options={Object.values(CaseSet).map((value) => ({ label: t(`sets.${value}`), value }))}
              value={set}
            />
          </div>

          <Controller
            control={control}
            name="skipped"
            render={({ field }) => (
              <FieldSet>
                <FieldLegend>{t("form.cases")}</FieldLegend>
                {ready.length === 0 ? <p className="text-mute">{t("form.noReady")}</p> : null}
                {ready.map((item) => (
                  <Field key={item.id} orientation="horizontal">
                    <Checkbox
                      checked={!field.value.includes(item.id)}
                      id={`case-${item.id}`}
                      onCheckedChange={(checked) =>
                        field.onChange(
                          checked === true ? field.value.filter((id) => id !== item.id) : [...field.value, item.id]
                        )
                      }
                    />
                    <FieldLabel htmlFor={`case-${item.id}`}>{item.task.title}</FieldLabel>
                  </Field>
                ))}
              </FieldSet>
            )}
          />

          <section className="flex flex-col gap-3">
            <div className="flex flex-col gap-1">
              <h2 className="text-heading-h3">{t("form.variants")}</h2>
              <p className="text-mute">{t("form.current")}</p>
            </div>
            {variants.fields.map((field, index) => (
              <VariantFields
                catalog={catalog}
                flows={flows}
                key={field.id}
                members={members.filter((member) => member.enabled)}
                number={index + 2}
                onChange={(value) => variants.update(index, value)}
                onRemove={() => variants.remove(index)}
                value={values.variants[index] ?? NEW_VARIANT}
              />
            ))}
            {variants.fields.length < MAX_VARIANTS - 1 ? (
              <Button className="self-start" onClick={() => variants.append(NEW_VARIANT)} variant="outline">
                {t("form.addVariant")}
              </Button>
            ) : null}
          </section>

          <div className="grid gap-4 md:grid-cols-3">
            <Controller
              control={control}
              name="trials"
              render={({ field }) => (
                <TextField label={t("form.trials")} onValueChange={field.onChange} value={field.value} />
              )}
            />
            <Controller
              control={control}
              name="budget"
              render={({ field }) => (
                <TextField
                  description={t("form.budgetHint")}
                  label={t("form.budget")}
                  onValueChange={field.onChange}
                  value={field.value}
                />
              )}
            />
            <Controller
              control={control}
              name="judgeModel"
              render={({ field }) => (
                <SelectField
                  description={t("form.judgeHint")}
                  label={t("form.judge")}
                  onValueChange={field.onChange}
                  options={MODEL_ORDER.map((model) => ({ label: model, value: model }))}
                  value={field.value}
                />
              )}
            />
          </div>
        </FieldGroup>
        <p>
          {t("form.estimate", {
            cost: formatUsd(
              estimateUsd(
                chosen.map((item) => item.runCostUsd),
                trials,
                values.variants.length + 1
              )
            )
          })}
        </p>
        <SaveError messages={[...invalid, start.error?.message]} title={t("form.notStarted")} />
        <Button className="self-start" loading={start.isPending} type="submit">
          {t("form.start")}
        </Button>
      </form>
    </>
  );
}

type NewEvaluationPageProps = {
  /** What the address asks for; the rest is chosen from the cases there are. */
  scope: { projectId?: string; set?: CaseSet };
  onScopeChange(scope: { projectId: string; set: CaseSet }): void;
};

export function NewEvaluationPage({ scope, onScopeChange }: NewEvaluationPageProps) {
  const projects = useProjects();
  const catalog = useAgentCatalog();
  const flows = useFlows();
  const { cases } = useEvaluations();
  const members = useTeams(projects);
  const set = scope.set ?? CaseSet.REGRESSION;
  const withCase = cases.find((item) => item.state === CaseState.READY && item.set === set);
  const projectId = scope.projectId ?? withCase?.projectId ?? projects[0]?.id ?? "";
  return (
    <NewEvaluationForm
      cases={cases}
      catalog={catalog}
      flows={flows}
      key={`${projectId}:${set}`}
      members={members.filter((member) => member.projectId === projectId)}
      onScopeChange={onScopeChange}
      projectId={projectId}
      projects={projects}
      set={set}
    />
  );
}
