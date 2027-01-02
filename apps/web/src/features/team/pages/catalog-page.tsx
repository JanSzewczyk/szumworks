import {
  Badge,
  Button,
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@szum-tech/design-system";
import type { CatalogEntry, NameFinding } from "@szumworks/shared/schemas/agent-catalog";
import type { Project } from "@szumworks/shared/schemas/project";
import type { Member } from "@szumworks/shared/schemas/team";
import { CatalogKind } from "@szumworks/shared/types/agent-catalog";
import { Link } from "@tanstack/react-router";
import { SearchXIcon } from "lucide-react";
import * as React from "react";
import { useTranslation } from "react-i18next";
import { SelectField } from "~/components/ui/select-field";
import { TextField } from "~/components/ui/text-fields";
import { useProjects } from "~/features/projects";
import { useAgentCatalog } from "../queries/use-agent-catalog";
import { useNameCheck } from "../queries/use-name-check";
import { useTeams } from "../queries/use-teams";

type FindingsProps = {
  findings: Array<NameFinding>;
};

function Findings({ findings }: FindingsProps) {
  const { t } = useTranslation("catalog");

  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-heading-h2">{t("nameCheck")}</h2>
      {findings.length === 0 ? (
        <p className="text-mute">{t("allExist")}</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("place")}</TableHead>
              <TableHead>{t("missingName")}</TableHead>
              <TableHead>{t("maybe")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {findings.map((finding) => (
              <TableRow key={`${finding.projectId}|${finding.place}|${finding.name}`}>
                <TableCell className="whitespace-normal">
                  {finding.projectName}
                  <div className="text-mute break-all">{finding.place}</div>
                </TableCell>
                <TableCell className="whitespace-normal">
                  <Badge variant="error">{t(`kinds.${finding.kind}`)}</Badge>
                  <div className="break-all">{finding.name}</div>
                </TableCell>
                <TableCell className="break-all whitespace-normal">
                  {finding.suggestions.length > 0 ? finding.suggestions.join(", ") : t("noSuggestion")}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </section>
  );
}

type UsersProps = {
  entry: CatalogEntry;
  members: Array<Member>;
  projects: Array<Project>;
};

function Users({ entry, members, projects }: UsersProps) {
  const { t } = useTranslation("catalog");
  const users = members.filter(
    (member) =>
      member.settings.base.kind === entry.kind &&
      member.settings.base.ref === entry.name &&
      (entry.projectId === null || entry.projectId === member.projectId)
  );
  if (users.length === 0) return <span className="text-mute">{t("nobody")}</span>;

  return (
    <ul>
      {users.map((member) => (
        <li key={member.id}>
          <Button asChild className="h-auto justify-start px-0 text-left whitespace-normal" variant="link">
            <Link
              params={{ memberId: member.id, projectId: member.projectId }}
              to="/projects/$projectId/team/$memberId"
            >
              {member.settings.name} ({projects.find((project) => project.id === member.projectId)?.name})
            </Link>
          </Button>
        </li>
      ))}
    </ul>
  );
}

export function CatalogPage() {
  const { t } = useTranslation("catalog");
  const catalog = useAgentCatalog();
  const findings = useNameCheck();
  const projects = useProjects();
  const members = useTeams(projects);
  const [kind, setKind] = React.useState<string>(CatalogKind.AGENT);
  const [search, setSearch] = React.useState("");
  const needle = search.trim().toLowerCase();
  const shown = catalog.entries.filter(
    (entry) =>
      entry.kind === kind && `${entry.name} ${entry.description} ${entry.origin}`.toLowerCase().includes(needle)
  );

  return (
    <>
      <h1 className="text-heading-h1">{t("title")}</h1>

      <Findings findings={findings} />

      <section className="flex flex-col gap-4">
        <div className="grid gap-4 md:grid-cols-2">
          <SelectField
            label={t("kind")}
            onValueChange={setKind}
            options={[
              { label: t("agents"), value: CatalogKind.AGENT },
              { label: t("skills"), value: CatalogKind.SKILL }
            ]}
            value={kind}
          />
          <TextField label={t("search")} onValueChange={setSearch} value={search} />
        </div>
        <p className="text-mute">{t("count", { total: shown.length })}</p>
        {shown.length === 0 ? (
          <Empty className="border border-dashed">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <SearchXIcon />
              </EmptyMedia>
              <EmptyTitle>{t("noMatch")}</EmptyTitle>
              <EmptyDescription>{t("noMatchHint")}</EmptyDescription>
            </EmptyHeader>
            {needle ? (
              <EmptyContent>
                <Button onClick={() => setSearch("")} variant="outline">
                  {t("clearSearch")}
                </Button>
              </EmptyContent>
            ) : null}
          </Empty>
        ) : (
          <Table className="table-fixed">
            <TableHeader>
              <TableRow>
                <TableHead className="w-2/5">{t("nameAndDescription")}</TableHead>
                <TableHead>{t("toolsAndModel")}</TableHead>
                <TableHead>{t("source")}</TableHead>
                <TableHead>{t("usedBy")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {shown.map((entry) => (
                <TableRow className="align-top" key={entry.file}>
                  <TableCell className="whitespace-normal">
                    <div className="break-all">{entry.name}</div>
                    <div className="text-mute line-clamp-3">{entry.description}</div>
                  </TableCell>
                  <TableCell className="whitespace-normal">
                    <div className="line-clamp-3">
                      {entry.tools ?? (entry.kind === CatalogKind.AGENT ? t("allTools") : "—")}
                    </div>
                    <div className="text-mute">{entry.model ?? t("sessionModel")}</div>
                  </TableCell>
                  <TableCell className="break-all whitespace-normal">{entry.origin}</TableCell>
                  <TableCell className="whitespace-normal">
                    <Users entry={entry} members={members} projects={projects} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </section>
    </>
  );
}
