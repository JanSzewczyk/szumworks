import { Button, toast } from "@szum-tech/design-system";
import { formatDateTime } from "@szumworks/shared/i18n/language";
import type { EditedFlow, FlowContent, FlowVersion } from "@szumworks/shared/schemas/flow";
import type { RunFlow } from "@szumworks/shared/types/flow";
import { isEditableFlow } from "@szumworks/shared/utils/flow";
import { useMutation } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { PencilIcon } from "lucide-react";
import * as React from "react";
import { useTranslation } from "react-i18next";
import { queries, queryClient, unwrap } from "~/api/queries";
import { SaveError } from "~/components/ui/save-error";
import { SelectField } from "~/components/ui/select-field";
import { restoreFlow, saveFlow } from "../api/flows";

import { FlowEditor } from "./flow-editor";
import { FlowTable } from "./flow-table";

type FlowViewProps = {
  flow: RunFlow;
  /** Newest first. */
  versions: ReadonlyArray<FlowVersion>;
};

/** One flow: its steps, its earlier versions and, where there is something to change, its editor. */
export function FlowView({ flow, versions }: FlowViewProps) {
  const { t } = useTranslation("flows");
  const [isEditing, setIsEditing] = React.useState(false);
  const [shownVersion, setShownVersion] = React.useState<number | null>(null);
  const [current] = versions;
  const shown = versions.find(({ version }) => version === shownVersion) ?? current;

  const change = useMutation({
    mutationFn: ({ request }: { request(): ReturnType<typeof saveFlow>; done: string }) => unwrap(request()),
    onSuccess(_: EditedFlow, { done }) {
      toast.success(done, { description: t("proposed") });
      setIsEditing(false);
      setShownVersion(null);
      return queryClient.invalidateQueries({ queryKey: queries.flows().queryKey });
    }
  });

  if (!(shown && current)) return <FlowTable flow={flow} />;

  function versionLabel({ createdAt, version }: FlowVersion): string {
    const context = version === current?.version ? "current" : undefined;
    return createdAt === null
      ? t("versionBuiltIn", { context, version })
      : t("versionOption", { context, date: formatDateTime(createdAt, "short"), version });
  }

  function save(content: FlowContent): void {
    const basedOn = current?.version ?? 0;
    change.mutate({ done: t("saved"), request: () => saveFlow(flow, { basedOn, content }) });
  }

  if (isEditing) {
    return (
      <FlowEditor
        content={current.content}
        error={change.error?.message}
        flow={flow}
        onCancel={() => {
          change.reset();
          setIsEditing(false);
        }}
        onSave={save}
        pending={change.isPending}
      />
    );
  }

  const { maxFixRounds } = shown.content;
  const isCurrent = shown.version === current.version;
  return (
    <div className="flex flex-col gap-4">
      <FlowTable flow={flow} flowPlan={{ ...shown.content, version: shown.version }} />
      {isEditableFlow(flow) ? (
        <>
          <p className="text-body-sm">
            {maxFixRounds === null ? t("roundsIs", { context: "factory" }) : t("roundsIs", { rounds: maxFixRounds })}
          </p>
          <div className="flex flex-wrap items-end gap-4">
            {versions.length > 1 ? (
              <div className="w-72 max-w-full">
                <SelectField
                  label={t("version")}
                  onValueChange={(value) => setShownVersion(Number(value))}
                  options={versions.map((item) => ({ label: versionLabel(item), value: String(item.version) }))}
                  value={String(shown.version)}
                />
              </div>
            ) : null}
            {isCurrent ? (
              <Button onClick={() => setIsEditing(true)} variant="outline">
                <PencilIcon />
                {t("edit")}
              </Button>
            ) : (
              <Button
                loading={change.isPending}
                onClick={() => change.mutate({ done: t("restored"), request: () => restoreFlow(flow, shown.version) })}
                variant="outline"
              >
                {t("restore")}
              </Button>
            )}
            {versions.length > 1 ? (
              <Button asChild className="text-primary-text px-0" variant="link">
                <Link to="/evaluations">{t("toEvaluations")}</Link>
              </Button>
            ) : null}
          </div>
          <SaveError messages={[change.error?.message]} title={t("notSaved")} />
        </>
      ) : null}
    </div>
  );
}
