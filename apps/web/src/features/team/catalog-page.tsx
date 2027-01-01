import {
  Badge,
  Button,
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@szum-tech/design-system";
import {
  type AgentCatalog,
  type CatalogEntry,
  CatalogKind,
  type Member,
  type NameFinding,
  type Project
} from "@szumworks/shared";
import { Link } from "@tanstack/react-router";
import * as React from "react";

import { SelectField } from "~/components/select-field.tsx";
import { TextField } from "~/components/text-fields.tsx";
import { ui } from "~/i18n/index.ts";

type FindingsProps = {
  findings: Array<NameFinding>;
};

function Findings({ findings }: FindingsProps) {
  const text = ui().catalog;

  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-heading-h2">{text.nameCheck}</h2>
      {findings.length === 0 ? (
        <p className="text-mute">{text.allExist}</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{text.place}</TableHead>
              <TableHead>{text.missingName}</TableHead>
              <TableHead>{text.maybe}</TableHead>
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
                  <Badge variant="error">{text.kinds[finding.kind]}</Badge>
                  <div className="break-all">{finding.name}</div>
                </TableCell>
                <TableCell className="break-all whitespace-normal">
                  {finding.suggestions.length > 0 ? finding.suggestions.join(", ") : text.noSuggestion}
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
  const users = members.filter(
    (member) =>
      member.settings.base.kind === entry.kind &&
      member.settings.base.ref === entry.name &&
      (entry.projectId === null || entry.projectId === member.projectId)
  );
  if (users.length === 0) return <span className="text-mute">{ui().catalog.nobody}</span>;

  return (
    <ul>
      {users.map((member) => (
        <li key={member.id}>
          <Button asChild className="h-auto justify-start px-0 text-left whitespace-normal" variant="link">
            <Link params={{ memberId: member.id, projectId: member.projectId }} to="/zespol/$projectId/$memberId">
              {member.settings.name} ({projects.find((project) => project.id === member.projectId)?.name})
            </Link>
          </Button>
        </li>
      ))}
    </ul>
  );
}

type CatalogPageProps = {
  catalog: AgentCatalog;
  findings: Array<NameFinding>;
  projects: Array<Project>;
  members: Array<Member>;
};

export function CatalogPage({ catalog, findings, projects, members }: CatalogPageProps) {
  const [kind, setKind] = React.useState<string>(CatalogKind.AGENT);
  const [search, setSearch] = React.useState("");
  const needle = search.trim().toLowerCase();
  const text = ui().catalog;
  const shown = catalog.entries.filter(
    (entry) =>
      entry.kind === kind && `${entry.name} ${entry.description} ${entry.origin}`.toLowerCase().includes(needle)
  );

  return (
    <>
      <Button asChild className="self-start px-0" variant="link">
        <Link to="/zespol">{ui().team.title}</Link>
      </Button>
      <h1 className="text-heading-h1">{text.title}</h1>

      <Findings findings={findings} />

      <section className="flex flex-col gap-4">
        <div className="grid gap-4 md:grid-cols-2">
          <SelectField
            label={text.kind}
            onValueChange={setKind}
            options={[
              { label: text.agents, value: CatalogKind.AGENT },
              { label: text.skills, value: CatalogKind.SKILL }
            ]}
            value={kind}
          />
          <TextField label={text.search} onValueChange={setSearch} value={search} />
        </div>
        <p className="text-mute">{text.count(shown.length)}</p>
        {shown.length === 0 ? (
          <Empty className="border border-dashed">
            <EmptyHeader>
              <EmptyTitle>{text.noMatch}</EmptyTitle>
              <EmptyDescription>{text.noMatchHint}</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <Table className="table-fixed">
            <TableHeader>
              <TableRow>
                <TableHead className="w-2/5">{text.nameAndDescription}</TableHead>
                <TableHead>{text.toolsAndModel}</TableHead>
                <TableHead>{text.source}</TableHead>
                <TableHead>{text.usedBy}</TableHead>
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
                      {entry.tools ?? (entry.kind === CatalogKind.AGENT ? text.allTools : "—")}
                    </div>
                    <div className="text-mute">{entry.model ?? text.sessionModel}</div>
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
