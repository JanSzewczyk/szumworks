import { Button } from "@szum-tech/design-system";
import type { Template } from "@szumworks/shared/schemas/team";
import { catalogFor } from "@szumworks/shared/utils/agent-catalog";
import { resolveMember } from "@szumworks/shared/utils/member";
import { useNavigate } from "@tanstack/react-router";
import { PencilIcon } from "lucide-react";
import * as React from "react";
import { useTranslation } from "react-i18next";

import { AgentHeader } from "~/components/ui/agent-header";
import { Section } from "~/components/ui/section";
import { FirstProject, useProjects } from "~/features/projects";
import { useRuns } from "~/features/runs";
import { live, REFRESH_MS } from "~/lib/query-client";
import { AddToProjectDialog } from "../components/add-to-project-dialog";
import { AgentDetails } from "../components/agent-details";
import { AgentMenu } from "../components/agent-menu";
import { AgentUses } from "../components/agent-uses";
import { EditAgentDialog } from "../components/edit-agent-dialog";
import { RemoveAgentDialog } from "../components/remove-agent-dialog";
import { ROLE_ICONS } from "../constants/agent-icons";
import { useAddToProject } from "../mutations/use-add-to-project";
import { useEditAgent } from "../mutations/use-edit-agent";
import { useRemoveAgent } from "../mutations/use-remove-agent";
import { useAgentCatalog } from "../queries/use-agent-catalog";
import { useMemberDefaults } from "../queries/use-member-defaults";
import { useTeams } from "../queries/use-teams";
import { useTemplates } from "../queries/use-templates";
import { isAgentBaseMissing } from "../utils/agent-list";
import { usesOf } from "../utils/agent-uses";

type AgentProps = {
  template: Template;
  others: Array<Template>;
  onRemoved(): Promise<void>;
};

function Agent({ template, others, onRemoved }: AgentProps) {
  const { t } = useTranslation("team");
  const projects = useProjects(live(REFRESH_MS));
  const members = useTeams(projects, live(REFRESH_MS));
  const runs = useRuns();
  const catalog = useAgentCatalog();
  const limits = useMemberDefaults();
  const [dialog, setDialog] = React.useState<"edit" | "remove" | null>(null);
  const editRef = React.useRef<HTMLButtonElement>(null);
  const menuRef = React.useRef<HTMLButtonElement>(null);
  const { settings } = resolveMember(limits, template.settings, {});
  const add = useAddToProject(template.id);
  const edit = useEditAgent(template.id);
  const remove = useRemoveAgent(template.id, { onRemoved });
  const uses = usesOf(template.id, settings, { members, projects, runs });
  const { base, name, role } = settings;
  const shared = catalogFor(catalog, null);
  const entry = shared.entries.find((item) => item.kind === base.kind && item.name === base.ref);
  const isBaseMissing = isAgentBaseMissing(
    base,
    members.filter((member) => member.templateId === template.id),
    catalog
  );

  return (
    <>
      <AgentHeader hint={t(`roles.${role}`)} icon={ROLE_ICONS[role]} title={name}>
        <div className="flex items-center gap-2">
          <Button onClick={() => setDialog("edit")} ref={editRef} variant="outline">
            <PencilIcon />
            {t("editAgent")}
          </Button>
          <AgentMenu menuRef={menuRef} onRemove={() => setDialog("remove")} />
        </div>
      </AgentHeader>
      {dialog === "edit" ? (
        <EditAgentDialog
          agent={template}
          catalog={shared}
          isBaseMissing={isBaseMissing}
          limits={limits}
          onClose={() => {
            setDialog(null);
            edit.settle();
          }}
          onReturnFocus={() => editRef.current?.focus()}
          onSave={edit.save}
          used={others.flatMap((other) => other.settings.base ?? [])}
        />
      ) : null}
      <RemoveAgentDialog
        agent={template}
        error={remove.error?.message ?? null}
        isOpen={dialog === "remove"}
        isPending={remove.isPending}
        onOpenChange={(isOpen) => {
          setDialog(isOpen ? "remove" : null);
          remove.reset();
        }}
        onRemove={() => remove.mutate()}
        returnFocusRef={menuRef}
      />
      <AgentDetails about={entry?.description} isBaseMissing={isBaseMissing} settings={settings} />
      {projects.length === 0 ? (
        <FirstProject hint={t("notUsedHint")} title={t("notUsed")} />
      ) : (
        <Section
          action={
            <AddToProjectDialog
              agent={settings}
              onAdd={add.mutateAsync}
              projects={projects}
              usedIn={uses.map(({ project }) => project.id)}
            />
          }
          title={t("inProjects")}
        >
          {uses.length > 0 ? <AgentUses uses={uses} /> : <p className="text-mute">{t("notUsed")}</p>}
        </Section>
      )}
    </>
  );
}

type AgentPageProps = {
  agentId: string;
  /** Shown when there is no such agent. */
  fallback: React.ReactNode;
};

/** What an agent is set to and where it works. */
export function AgentPage({ agentId, fallback }: AgentPageProps) {
  const navigate = useNavigate();
  const templates = useTemplates();
  const found = templates.find(({ id }) => id === agentId);
  /** Shown until the list of agents takes over, which knows first that the agent is gone. */
  const [removed, setRemoved] = React.useState<Template | null>(null);
  const template = found ?? removed;
  if (!template) return fallback;
  return (
    <Agent
      onRemoved={() => {
        setRemoved(template);
        return navigate({ to: "/team" });
      }}
      others={templates.filter(({ id }) => id !== agentId)}
      template={template}
    />
  );
}
