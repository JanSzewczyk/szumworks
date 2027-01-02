import { Button, Tabs, TabsContent, TabsList, TabsTrigger, toast } from "@szum-tech/design-system";
import type { EditedFlow, FlowContent } from "@szumworks/shared/schemas/flow";
import type { RunStepKind } from "@szumworks/shared/types/flow";
import { isEditableFlow, isSameContent } from "@szumworks/shared/utils/flow";
import { Link, useNavigate } from "@tanstack/react-router";
import * as React from "react";
import { useTranslation } from "react-i18next";

import { SaveError } from "~/components/ui/save-error";
import { flowName } from "~/utils/flow-name";

import { FlowEditor } from "../components/flow-editor";
import { FlowGraphView } from "../components/flow-graph-view";
import { FlowList } from "../components/flow-list";
import { FlowSettings } from "../components/flow-settings";
import { useChangeFlow } from "../mutations/use-change-flow";
import { useFlow } from "../queries/use-flow";
import { currentVersion, stepsOfContent } from "../utils/edited-flow";
import { type FlowView, parseFlowView } from "../utils/flow-search";
import { useIsNarrow } from "../utils/use-is-narrow";

type DraftEditorProps = {
  edited: EditedFlow;
  /** Ignored when the draft does not have it. */
  step: RunStepKind | undefined;
  /** Without one the width of the window decides. */
  view: FlowView | undefined;
  onStepChange(step: RunStepKind | undefined): void;
  onViewChange(view: FlowView | undefined): void;
};

/** Holds the draft, whatever shows it: the view that is not open does not exist. */
function DraftEditor({ edited, step, view, onStepChange, onViewChange }: DraftEditorProps) {
  const { t } = useTranslation(["flows", "common"]);
  const navigate = useNavigate();
  const isNarrow = useIsNarrow();
  const { flow, versions } = edited;
  const current = currentVersion(edited);
  /** Kept from the start: a version saved meanwhile somewhere else must not be overwritten unseen. */
  const [base] = React.useState(current);
  const [draft, setDraft] = React.useState(base.content);
  const [shown, setShown] = React.useState(base.version);
  /** What has just changed, for those who do not see it. */
  const [said, setSaid] = React.useState("");
  /** Another version, only to look at and restore. The draft waits. */
  const other = shown === base.version ? undefined : versions.find(({ version }) => version === shown);
  const content = other?.content ?? draft;

  const change = useChangeFlow(flow, {
    onChanged({ type }) {
      toast.success(type === "save" ? t("saved") : t("restored"), { description: t("proposed") });
      /** Back must not open the editor again. */
      void navigate({ params: { flowId: flow }, replace: true, search: { view }, to: "/flows/$flowId" });
    }
  });

  function editDraft(next: FlowContent, text = ""): void {
    setDraft(next);
    setSaid(text);
  }

  const settings = (
    <FlowSettings
      maxFixRounds={content.maxFixRounds}
      onRoundsChange={other ? undefined : (maxFixRounds) => editDraft({ ...draft, maxFixRounds })}
      onShow={
        change.isPending
          ? undefined
          : (version) => {
              change.reset();
              setShown(version);
            }
      }
      shown={shown}
      versions={versions}
    />
  );

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-2">
          <h1 className="text-heading-h1">{t("editTitle", { flow: flowName(flow) })}</h1>
          <p className="text-mute">{t("editHint")}</p>
        </div>
        <div className="flex gap-2">
          <Button asChild variant="outline">
            <Link params={{ flowId: flow }} replace search={{ view }} to="/flows/$flowId">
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
      <p className="sr-only" role="status">
        {said}
      </p>
      <Tabs
        className="gap-6"
        onValueChange={(value) => onViewChange(parseFlowView(value))}
        value={view ?? (isNarrow ? "list" : "graph")}
      >
        <TabsList>
          <TabsTrigger value="graph">{t("views.graph")}</TabsTrigger>
          <TabsTrigger value="list">{t("views.list")}</TabsTrigger>
        </TabsList>
        <TabsContent value="graph">
          <FlowGraphView
            content={content}
            flow={flow}
            onChange={other ? undefined : editDraft}
            onStepChange={onStepChange}
            settings={settings}
            step={step}
          />
        </TabsContent>
        <TabsContent className="flex flex-col gap-6" value="list">
          {other ? (
            <FlowList flow={flow} steps={stepsOfContent(flow, other.content)} />
          ) : (
            <FlowEditor draft={draft} flow={flow} onChange={editDraft} />
          )}
          {settings}
        </TabsContent>
      </Tabs>
    </>
  );
}

type FlowEditPageProps = Omit<DraftEditorProps, "edited"> & {
  flowId: string;
  /** Shown when there is no such flow, or nothing to change in it. */
  fallback: React.ReactNode;
};

export function FlowEditPage({ flowId, fallback, ...props }: FlowEditPageProps) {
  const edited = useFlow(flowId);
  if (!(edited && isEditableFlow(edited.flow))) return fallback;
  return <DraftEditor {...props} edited={edited} key={flowId} />;
}
