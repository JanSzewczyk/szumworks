import {
  Button,
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger
} from "@szum-tech/design-system";
import { STATISTICS_PERIODS } from "@szumworks/shared/constants/statistics";
import type { Statistics, StatisticsFilter } from "@szumworks/shared/schemas/statistics";
import { RunFlow } from "@szumworks/shared/types/flow";
import { LineKind } from "@szumworks/shared/types/project";
import { useTranslation } from "react-i18next";
import { SelectField } from "~/components/ui/select-field";
import { flowName } from "~/utils/flow-name";
import { RunsContext } from "../components/runs-context";
import {
  AttentionView,
  ConfigsView,
  FixesView,
  FlowsView,
  QualityView,
  ReviewersView,
  StopsView
} from "../components/views";
import { useStatistics } from "../queries/use-statistics";
import { STATISTICS_VIEWS, type StatisticsView } from "../utils/statistics-view";

/** A select cannot hold an empty value. */
const ALL = "all";

const VIEWS = {
  attention: AttentionView,
  configs: ConfigsView,
  fixes: FixesView,
  flows: FlowsView,
  quality: QualityView,
  reviewers: ReviewersView,
  stops: StopsView
} as const;

type FiltersProps = {
  filter: StatisticsFilter;
  options: Statistics["options"];
  onChange(filter: StatisticsFilter): void;
};

function Filters({ filter, options, onChange }: FiltersProps) {
  const { t } = useTranslation(["statistics", "common", "tasks"]);

  const fields = [
    { key: "projectId", label: t("common:project"), options: options.projects },
    { key: "modulePath", label: t("common:module"), options: options.modules },
    {
      key: "line",
      label: t("filters.line"),
      options: Object.values(LineKind).map((line) => ({ label: t(`tasks:lines.${line}`), value: line }))
    },
    {
      key: "flow",
      label: t("filters.flow"),
      options: Object.values(RunFlow).map((flow) => ({ label: flowName(flow), value: flow }))
    },
    { key: "memberId", label: t("filters.member"), options: options.members },
    { key: "model", label: t("common:model"), options: options.models },
    { key: "configVersionId", label: t("filters.config"), options: options.configs },
    {
      key: "days",
      label: t("filters.period"),
      options: STATISTICS_PERIODS.map((days) => ({ label: t("filters.days", { count: days }), value: String(days) }))
    }
  ] as const;

  return (
    <div className="flex flex-col items-start gap-3">
      <div className="grid w-full grid-cols-2 gap-4 lg:grid-cols-4">
        {fields.map(({ key, label, options: choices }) => (
          <SelectField
            key={key}
            label={label}
            onValueChange={(value) => {
              const { [key]: previous, ...rest } = filter;
              const chosen = value === ALL ? undefined : key === "days" ? Number(value) : value;
              onChange(chosen === undefined ? rest : { ...rest, [key]: chosen });
            }}
            options={[{ label: key === "days" ? t("filters.anyTime") : t("common:all"), value: ALL }, ...choices]}
            value={String(filter[key] ?? ALL)}
          />
        ))}
      </div>
      {Object.keys(filter).length > 0 ? (
        <Button onClick={() => onChange({})} size="sm" variant="outline">
          {t("filters.clear")}
        </Button>
      ) : null}
    </div>
  );
}

type StatisticsPageProps = {
  filter: StatisticsFilter;
  view: StatisticsView;
  onFilterChange(filter: StatisticsFilter): void;
  onViewChange(view: StatisticsView): void;
};

export function StatisticsPage({ filter, view, onFilterChange, onViewChange }: StatisticsPageProps) {
  const statistics = useStatistics(filter);
  const { t } = useTranslation("statistics");
  const isEmpty = statistics.total === 0 && Object.keys(filter).length === 0;

  return (
    <RunsContext value={statistics.runs}>
      <div className="flex flex-col gap-1">
        <h1 className="text-heading-h1">{t("title")}</h1>
        <p className="text-mute">{t("estimate")}</p>
      </div>
      {isEmpty ? (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyTitle>{t("none")}</EmptyTitle>
            <EmptyDescription>{t("noneHint")}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <>
          <Filters filter={filter} onChange={onFilterChange} options={statistics.options} />
          <p className="text-mute">{t("total", { count: statistics.total })}</p>
          <Tabs className="gap-6" onValueChange={(value) => onViewChange(value as StatisticsView)} value={view}>
            <TabsList className="max-w-full justify-start overflow-x-auto overflow-y-hidden" variant="line">
              {STATISTICS_VIEWS.map((key) => (
                <TabsTrigger key={key} value={key}>
                  {t(`views.${key}`)}
                </TabsTrigger>
              ))}
            </TabsList>
            {STATISTICS_VIEWS.map((key) => {
              const View = VIEWS[key];
              return (
                <TabsContent className="flex flex-col gap-6" key={key} value={key}>
                  <View statistics={statistics} />
                </TabsContent>
              );
            })}
          </Tabs>
        </>
      )}
    </RunsContext>
  );
}
