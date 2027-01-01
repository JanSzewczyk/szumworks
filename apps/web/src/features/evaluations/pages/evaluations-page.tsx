import { Button, Tabs, TabsContent, TabsList, TabsTrigger } from "@szum-tech/design-system";
import type { Evaluations } from "@szumworks/shared/schemas/evaluation";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";

import { removeCase, setCaseSet } from "../api/evaluations";

import { CasesTable } from "../components/cases-table";
import { EvaluationsTable } from "../components/evaluations-table";
import { Proposals } from "../components/proposals";
import { useEvaluationAction } from "../mutations/use-evaluation-action";

type EvaluationsPageProps = {
  data: Evaluations;
  tab: "cases" | "evaluations";
  onTabChange(tab: "cases" | "evaluations"): void;
};

export function EvaluationsPage({ data, tab, onTabChange }: EvaluationsPageProps) {
  const { t } = useTranslation("evaluations");
  const action = useEvaluationAction();

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-heading-h1">{t("title")}</h1>
        {data.cases.length > 0 ? (
          <Button asChild>
            <Link to="/evaluations/new">{t("new")}</Link>
          </Button>
        ) : null}
      </div>
      <Proposals proposals={data.proposals} />
      <Tabs className="gap-6" onValueChange={(value) => onTabChange(value as typeof tab)} value={tab}>
        <TabsList variant="line">
          <TabsTrigger value="evaluations">{t("tabs.evaluations")}</TabsTrigger>
          <TabsTrigger value="cases">{t("tabs.cases")}</TabsTrigger>
        </TabsList>
        <TabsContent value="evaluations">
          <EvaluationsTable evaluations={data.evaluations} />
        </TabsContent>
        <TabsContent value="cases">
          <CasesTable
            cases={data.cases}
            onRemove={(id) => action.mutate(() => removeCase(id))}
            onSetChange={(id, set) => action.mutate(() => setCaseSet(id, set))}
          />
        </TabsContent>
      </Tabs>
    </>
  );
}
