import {
  Avatar,
  AvatarFallback,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@szum-tech/design-system";
import { Link, type LinkProps } from "@tanstack/react-router";
import type { LucideIcon } from "lucide-react";
import type * as React from "react";
import { useTranslation } from "react-i18next";

import type { AgentMark } from "../utils/agent-list";
import { AgentState } from "./agent-state";

/** A phone has room only for the name, what is under it and the state. */
const WIDE = "max-md:hidden";

type PlacesProps = {
  names: Array<string>;
};

function Places({ names }: PlacesProps) {
  const { t } = useTranslation("team");
  const [first, ...others] = names;
  if (first === undefined) return <span className="text-muted-foreground">{t("noPlace")}</span>;
  return others.length > 0 ? t("places", { count: others.length, first }) : first;
}

type AgentRowProps = {
  icon: LucideIcon;
  /** The foreman and the guard stand out from the agents. */
  isBuiltIn?: boolean;
  name: string;
  /** For the focus after the agent was added. */
  linkId?: string;
  link: Pick<LinkProps, "params" | "to">;
  /** Under the name: what the agent is made from, or what it does now. */
  line: React.ReactNode;
  role: string;
  model: string;
  places: Array<string>;
  mark: AgentMark | null;
};

export function AgentRow({
  icon: Icon,
  isBuiltIn = false,
  name,
  linkId,
  link,
  line,
  role,
  model,
  places,
  mark
}: AgentRowProps) {
  const state = mark ? <AgentState mark={mark} /> : null;

  return (
    <TableRow className="relative">
      <TableCell className="py-2.5">
        <div className="flex items-center gap-3">
          <Avatar aria-hidden="true">
            <AvatarFallback className={isBuiltIn ? "bg-primary text-primary-foreground" : ""}>
              <Icon className="size-4" />
            </AvatarFallback>
          </Avatar>
          <div className="flex min-w-0 flex-1 flex-col">
            <Link {...link} className="text-body-sm truncate font-medium after:absolute after:inset-0" id={linkId}>
              {name}
            </Link>
            <span className="text-small truncate">{line}</span>
          </div>
          {state ? <span className="md:hidden">{state}</span> : null}
        </div>
      </TableCell>
      <TableCell className={`${WIDE} text-muted-foreground truncate`}>{role}</TableCell>
      <TableCell className={`${WIDE} text-muted-foreground truncate`}>{model}</TableCell>
      <TableCell className={`${WIDE} truncate`}>
        <Places names={places} />
      </TableCell>
      <TableCell className={WIDE}>{state}</TableCell>
    </TableRow>
  );
}

type AgentTableProps = {
  label: string;
  /** For a table whose columns are named by the one below it. */
  isHeaderHidden?: boolean;
  /** Rows of `AgentRow`. */
  children: React.ReactNode;
};

/** The same columns for the built-in agents and the others. */
export function AgentTable({ label, isHeaderHidden = false, children }: AgentTableProps) {
  const { t } = useTranslation(["team", "common"]);

  return (
    <Table aria-label={label} className="table-fixed">
      {/* The widths cannot stand on the headings: hidden ones leave the layout of the table. */}
      <colgroup>
        <col />
        <col className={`${WIDE} w-[15%]`} />
        <col className={`${WIDE} w-[11%]`} />
        <col className={`${WIDE} w-[18%]`} />
        <col className={`${WIDE} w-[16%]`} />
      </colgroup>
      <TableHeader className={isHeaderHidden ? "sr-only" : "max-md:sr-only"}>
        <TableRow>
          <TableHead scope="col">{t("template")}</TableHead>
          <TableHead className={WIDE} scope="col">
            {t("role")}
          </TableHead>
          <TableHead className={WIDE} scope="col">
            {t("common:model")}
          </TableHead>
          <TableHead className={WIDE} scope="col">
            {t("common:projects")}
          </TableHead>
          <TableHead className={WIDE} scope="col">
            {t("state")}
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>{children}</TableBody>
    </Table>
  );
}
