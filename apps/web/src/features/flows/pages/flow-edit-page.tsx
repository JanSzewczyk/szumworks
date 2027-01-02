import { Button, toast } from "@szum-tech/design-system";
import { MAX_FLOW_ROUNDS } from "@szumworks/shared/constants/flow";
import { formatDateTime } from "@szumworks/shared/i18n/language";
import type { EditedFlow, FlowVersion } from "@szumworks/shared/schemas/flow";
import { isEditableFlow, isSameContent } from "@szumworks/shared/utils/flow";
import { Link, useNavigate } from "@tanstack/react-router";
import * as React from "react";
import { useTranslation } from "react-i18next";

import { SaveError } from "~/components/ui/save-error";
import { SelectField } from "~/components/ui/select-field";
import { flowName } from "~/utils/flow-name";

import { FlowEditor } from "../components/flow-editor";
import { FlowList } from "../components/flow-list";
import { useChangeFlow } from "../mutations/use-change-flow";
import { useFlow } from "../queries/use-flow";
import { currentVersion, stepsOfContent } from "../utils/edited-flow";

/** A select cannot hold an empty value. */
const FACTORY = "factory";

/** Holds the draft, whatever shows it. */
function DraftEditor({ edited }: { edited: EditedFlow }) {
  const { t } = useTranslation(["flows", "common"]);
  const navigate = useNavigate();
  const { flow, versions } = edited;
  const current = currentVersion(edited);
  /** Kept from the start: a version saved meanwhile somewhere else must not be overwritten unseen. */
  const [base] = React.useState(current);
  const [draft, setDraft] = React.useState(base.content);
  const [shown, setShown] = React.useState(base.version);
  /** Another version, only to look at and restore. The draft waits. */
  const other = shown === base.version ? undefined : versions.find(({ version }) => version === shown);
  const { maxFixRounds } = other?.content ?? draft;

  const change = useChangeFlow(flow, {
    onChanged({ type }) {
      toast.success(type === "save" ? t("saved") : t("restored"), { description: t("proposed") });
      /** Back must not open the editor again. */
      void navigate({ params: { flowId: flow }, replace: true, to: "/flows/$flowId" });
    }
  });

  function versionLabel({ createdAt, version }: FlowVersion): string {
    const context = version === current.version ? "current" : undefined;
    return createdAt === null
      ? t("versionBuiltIn", { context, version })
      : t("versionOption", { context, date: formatDateTime(createdAt, "short"), version });
  }

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-2">
          <h1 className="text-heading-h1">{t("editTitle", { flow: flowName(flow) })}</h1>
          <p className="text-mute">{t("editHint")}</p>
        </div>
        <div className="flex gap-2">
          <Button asChild variant="outline">
            <Link params={{ flowId: flow }} replace to="/flows/$flowId">
              {t("common:cancel")}
            </Link>
          </Button>
          {other ? (
            <Button
              loading={change.isPending}
              onClick={() => change.mutate({ type: "restore", version: other.version })}
            >
              {t("restore")}
            </Button>
          ) : (
            <Button
              disabled={isSameContent(base.content, draft)}
              loading={change.isPending}
              onClick={() => change.mutate({ basedOn: base.version, content: draft, type: "save" })}
            >
              {t("save")}
            </Button>
          )}
        </div>
      </div>
      <SaveError messages={[change.error?.message]} title={t("notSaved")} />
      {other ? (
        <FlowList flow={flow} steps={stepsOfContent(flow, other.content)} />
      ) : (
        <FlowEditor draft={draft} flow={flow} onChange={setDraft} />
      )}
      <div className="flex flex-wrap items-end gap-4">
        <div className="w-72 max-w-full">
          <SelectField
            disabled={other !== undefined}
            label={t("rounds")}
            onValueChange={(value) => setDraft({ ...draft, maxFixRounds: value === FACTORY ? null : Number(value) })}
            options={[
              { label: t("roundsFactory"), value: FACTORY },
              ...Array.from({ length: MAX_FLOW_ROUNDS + 1 }, (_, rounds) => ({
                label: String(rounds),
                value: String(rounds)
              }))
            ]}
            value={maxFixRounds === null ? FACTORY : String(maxFixRounds)}
          />
        </div>
        {versions.length > 1 ? (
          <>
            <div className="w-72 max-w-full">
              <SelectField
                disabled={change.isPending}
                label={t("version")}
                onValueChange={(value) => {
                  change.reset();
                  setShown(Number(value));
                }}
                options={versions.map((item) => ({ label: versionLabel(item), value: String(item.version) }))}
                value={String(shown)}
              />
            </div>
            <Button asChild className="text-primary-text px-0" variant="link">
              <Link to="/evaluations">{t("toEvaluations")}</Link>
            </Button>
          </>
        ) : null}
      </div>
    </>
  );
}

type FlowEditPageProps = {
  flowId: string;
  /** Shown when there is no such flow, or nothing to change in it. */
  fallback: React.ReactNode;
};

export function FlowEditPage({ flowId, fallback }: FlowEditPageProps) {
  const edited = useFlow(flowId);
  if (!(edited && isEditableFlow(edited.flow))) return fallback;
  return <DraftEditor edited={edited} key={flowId} />;
}
