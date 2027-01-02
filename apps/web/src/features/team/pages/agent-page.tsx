import { Button } from "@szum-tech/design-system";
import type { Template } from "@szumworks/shared/schemas/team";
import { catalogFor } from "@szumworks/shared/utils/agent-catalog";
import { resolveMember } from "@szumworks/shared/utils/member";
import { Link } from "@tanstack/react-router";
import { PencilIcon } from "lucide-react";
import type * as React from "react";
import { useTranslation } from "react-i18next";

import { AgentHeader } from "~/components/ui/agent-header";
import { Section } from "~/components/ui/section";
import { FirstProject, useProjects } from "~/features/projects";
import { useRuns } from "~/features/runs";
import { live, REFRESH_MS } from "~/lib/query-client";
import { AddToProjectDialog } from "../components/add-to-project-dialog";
import { AgentDetails } from "../components/agent-details";
import { AgentUses } from "../components/agent-uses";
import { ROLE_ICONS } from "../constants/agent-icons";
import { useAddToProject } from "../mutations/use-add-to-project";
import { useAgentCatalog } from "../queries/use-agent-catalog";
import { useMemberDefaults } from "../queries/use-member-defaults";
import { useTeams } from "../queries/use-teams";
import { useTemplates } from "../queries/use-templates";
import { isAgentBaseMissing } from "../utils/agent-list";
import { usesOf } from "../utils/agent-uses";

function Agent({ template }: { template: Template }) {
  const { t } = useTranslation("team");
  const projects = useProjects(live(REFRESH_MS));
  const members = useTeams(projects, live(REFRESH_MS));
  const runs = useRuns();
  const catalog = useAgentCatalog();
  const { settings } = resolveMember(useMemberDefaults(), template.settings, {});
  const add = useAddToProject(template.id);
  const uses = usesOf(template.id, settings, { members, projects, runs });
  const { base, name, role } = settings;
  const entry = catalogFor(catalog, null).entries.find((item) => item.kind === base.kind && item.name === base.ref);

  return (
    <>
      <AgentHeader hint={t(`roles.${role}`)} icon={ROLE_ICONS[role]} title={name}>
        <Button asChild variant="outline">
          <Link params={{ templateId: template.id }} to="/team/templates/$templateId">
            <PencilIcon />
            {t("editAgent")}
          </Link>
        </Button>
      </AgentHeader>
      <AgentDetails
        about={entry?.description}
        isBaseMissing={isAgentBaseMissing(
          base,
          members.filter((member) => member.templateId === template.id),
          catalog
        )}
        settings={settings}
      />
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
  const template = useTemplates().find(({ id }) => id === agentId);
  return template ? <Agent template={template} /> : fallback;
}
