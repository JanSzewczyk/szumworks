import {
  Button,
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  ToggleGroup,
  ToggleGroupItem
} from "@szum-tech/design-system";
import { BaseKind } from "@szumworks/shared/types/team";
import { SearchIcon, SearchXIcon } from "lucide-react";
import * as React from "react";
import { useTranslation } from "react-i18next";

import { Section } from "~/components/ui/section";
import { ROLE_ICONS } from "../constants/agent-icons";
import { type AgentFilter, agentLine, agentLinkId, type ListedAgent, matchAgents } from "../utils/agent-list";
import { AgentRow, AgentTable } from "./agent-table";

type AgentListProps = {
  agents: Array<ListedAgent>;
};

/** Every agent of the system, whether a project uses it or not. */
export function AgentList({ agents }: AgentListProps) {
  const { t } = useTranslation("team");
  const [search, setSearch] = React.useState("");
  const [filter, setFilter] = React.useState<AgentFilter>("all");
  const searchRef = React.useRef<HTMLInputElement>(null);
  const shown = matchAgents(agents, search, filter);

  function clear(): void {
    setSearch("");
    setFilter("all");
    /** The button goes away with the message. */
    searchRef.current?.focus();
  }

  return (
    <Section
      action={
        <div className="flex flex-wrap items-center gap-3 max-sm:w-full">
          <InputGroup className="w-64 max-sm:w-full">
            <InputGroupInput
              aria-label={t("searchAgent")}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={t("search")}
              ref={searchRef}
              value={search}
            />
            <InputGroupAddon>
              <SearchIcon />
            </InputGroupAddon>
          </InputGroup>
          <ToggleGroup
            aria-label={t("base")}
            /** Empty after a click on the one that is on. */
            onValueChange={(value) => {
              if (value) setFilter(value as AgentFilter);
            }}
            type="single"
            value={filter}
            variant="outline"
          >
            <ToggleGroupItem value="all">{t("filters.all")}</ToggleGroupItem>
            <ToggleGroupItem value="claude">{t("filters.claude")}</ToggleGroupItem>
            <ToggleGroupItem value="own">{t("filters.own")}</ToggleGroupItem>
          </ToggleGroup>
        </div>
      }
      title={t("templates")}
    >
      {shown.length === 0 ? (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <SearchXIcon />
            </EmptyMedia>
            <EmptyTitle>{t("noMatch")}</EmptyTitle>
            <EmptyDescription>{t("noMatchHint")}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button onClick={clear} variant="outline">
              {t("clearFilters")}
            </Button>
          </EmptyContent>
        </Empty>
      ) : (
        <AgentTable label={t("templates")}>
          {shown.map(({ id, mark, places, settings }) => (
            <AgentRow
              icon={ROLE_ICONS[settings.role]}
              key={id}
              line={
                settings.base.kind === BaseKind.NONE ? (
                  agentLine(settings)
                ) : (
                  <span className="font-code">{agentLine(settings)}</span>
                )
              }
              link={{ params: { agentId: id }, to: "/team/$agentId" }}
              linkId={agentLinkId(id)}
              mark={mark}
              model={settings.model}
              name={settings.name}
              places={places}
              role={t(`roles.${settings.role}`)}
            />
          ))}
        </AgentTable>
      )}
    </Section>
  );
}
