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
  NameKind,
  type Project
} from "@szumworks/shared";
import { Link } from "@tanstack/react-router";
import * as React from "react";

import { SelectField } from "~/components/select-field.tsx";
import { TextField } from "~/components/text-fields.tsx";

const KIND_LABELS: Record<NameFinding["kind"], string> = {
  [NameKind.AGENT]: "Agent",
  [NameKind.SKILL]: "Skill",
  [NameKind.PLUGIN]: "Wtyczka"
};

type FindingsProps = {
  findings: Array<NameFinding>;
};

function Findings({ findings }: FindingsProps) {
  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-heading-h2">Kontrola nazw</h2>
      {findings.length === 0 ? (
        <p className="text-mute">Wszystkie nazwy używane w projektach i zespołach istnieją.</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Projekt i miejsce</TableHead>
              <TableHead>Nazwa, której nie ma</TableHead>
              <TableHead>Może chodzi o</TableHead>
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
                  <Badge variant="error">{KIND_LABELS[finding.kind]}</Badge>
                  <div className="break-all">{finding.name}</div>
                </TableCell>
                <TableCell className="whitespace-normal break-all">
                  {finding.suggestions.length > 0 ? finding.suggestions.join(", ") : "Brak podpowiedzi"}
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
  if (users.length === 0) return <span className="text-mute">Nikt</span>;

  return (
    <ul>
      {users.map((member) => (
        <li key={member.id}>
          <Button asChild className="h-auto justify-start px-0 text-left whitespace-normal" variant="link">
            <Link params={{ projectId: member.projectId, memberId: member.id }} to="/zespol/$projectId/$memberId">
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
  const shown = catalog.entries.filter(
    (entry) =>
      entry.kind === kind && `${entry.name} ${entry.description} ${entry.origin}`.toLowerCase().includes(needle)
  );

  return (
    <>
      <Button asChild className="self-start px-0" variant="link">
        <Link to="/zespol">Zespół</Link>
      </Button>
      <h1 className="text-heading-h1">Katalog agentów i skilli</h1>

      <Findings findings={findings} />

      <section className="flex flex-col gap-4">
        <div className="grid gap-4 md:grid-cols-2">
          <SelectField
            label="Rodzaj"
            onValueChange={setKind}
            options={[
              { value: CatalogKind.AGENT, label: "Agenci" },
              { value: CatalogKind.SKILL, label: "Skille" }
            ]}
            value={kind}
          />
          <TextField label="Szukaj" onValueChange={setSearch} value={search} />
        </div>
        <p className="text-mute">Pozycji: {shown.length}</p>
        {shown.length === 0 ? (
          <Empty className="border border-dashed">
            <EmptyHeader>
              <EmptyTitle>Nic nie pasuje</EmptyTitle>
              <EmptyDescription>Zmień szukaną frazę albo sprawdź źródła w Ustawieniach.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <Table className="table-fixed">
            <TableHeader>
              <TableRow>
                <TableHead className="w-2/5">Nazwa i opis</TableHead>
                <TableHead>Narzędzia i model</TableHead>
                <TableHead>Źródło</TableHead>
                <TableHead>Używają</TableHead>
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
                      {entry.tools ?? (entry.kind === CatalogKind.AGENT ? "Wszystkie narzędzia" : "—")}
                    </div>
                    <div className="text-mute">{entry.model ?? "model sesji"}</div>
                  </TableCell>
                  <TableCell className="whitespace-normal break-all">{entry.origin}</TableCell>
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
