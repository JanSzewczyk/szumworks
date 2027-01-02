import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@szum-tech/design-system";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";

import type { AgentUse } from "../utils/agent-uses";
import { AgentState } from "./agent-state";

/** A phone has the same under the name of the project. */
const WIDE = "max-md:hidden";

type AgentUsesProps = {
  uses: Array<AgentUse>;
};

/** The projects an agent works in. A row leads to the team of its project. */
export function AgentUses({ uses }: AgentUsesProps) {
  const { t } = useTranslation(["team", "common"]);

  return (
    <Table aria-label={t("inProjects")} className="md:table-fixed">
      <TableHeader className="max-md:sr-only">
        <TableRow>
          <TableHead className="md:w-[30%]" scope="col">
            {t("common:project")}
          </TableHead>
          <TableHead className={WIDE} scope="col">
            {t("scope")}
          </TableHead>
          <TableHead className={WIDE} scope="col">
            {t("differences.title")}
          </TableHead>
          <TableHead className="md:w-[16%]" scope="col">
            {t("state")}
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {uses.map(({ differences, mark, memberId, project, scope }) => (
          <TableRow className="relative" key={memberId}>
            <TableCell className="py-3 whitespace-normal">
              <Link
                className="text-body-sm font-medium wrap-anywhere after:absolute after:inset-0"
                params={{ projectId: project.id }}
                to="/projects/$projectId/team"
              >
                {project.name}
              </Link>
              <span className="text-small block wrap-anywhere md:hidden">{[scope, ...differences].join(", ")}</span>
            </TableCell>
            <TableCell className={`${WIDE} wrap-anywhere whitespace-normal`}>{scope}</TableCell>
            <TableCell className={`${WIDE} wrap-anywhere whitespace-normal`}>
              {differences.length > 0 ? (
                differences.join(", ")
              ) : (
                <span className="text-muted-foreground">{t("differences.none")}</span>
              )}
            </TableCell>
            <TableCell className="max-md:text-right">{mark ? <AgentState mark={mark} /> : null}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
