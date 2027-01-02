import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
  FieldError
} from "@szum-tech/design-system";
import type { CatalogEntry } from "@szumworks/shared/schemas/agent-catalog";
import { CatalogKind } from "@szumworks/shared/types/agent-catalog";
import * as React from "react";
import { useTranslation } from "react-i18next";

import { groupEntries, shortName } from "../utils/catalog-groups";

function Preview({ entry }: { entry: CatalogEntry }) {
  const { t } = useTranslation(["team", "catalog", "common"]);
  const tools = entry.tools ?? (entry.kind === CatalogKind.AGENT ? t("catalog:allTools") : null);

  return (
    <>
      <div className="flex flex-col gap-1">
        <h3 className="text-heading-h4 wrap-anywhere">{shortName(entry.name)}</h3>
        <span className="font-code text-body-xs text-muted-foreground wrap-anywhere">{entry.name}</span>
      </div>
      <p className="text-body-sm wrap-anywhere">{entry.description}</p>
      <dl className="text-body-sm grid grid-cols-[6rem_minmax(0,1fr)] gap-x-4 gap-y-2 [&>dd]:wrap-anywhere">
        {tools ? (
          <>
            <dt className="text-muted-foreground">{t("picker.tools")}</dt>
            <dd>{tools}</dd>
          </>
        ) : null}
        {entry.model ? (
          <>
            <dt className="text-muted-foreground">{t("common:model")}</dt>
            <dd>{entry.model}</dd>
          </>
        ) : null}
        <dt className="text-muted-foreground">{t("catalog:source")}</dt>
        <dd>{entry.origin}</dd>
      </dl>
    </>
  );
}

export type CatalogPickerProps = {
  kind: CatalogKind;
  /** Of that kind. */
  entries: Array<CatalogEntry>;
  /** Names that an agent is made from already; they can be chosen again. */
  used: Array<string>;
  /** Files that are not on the list, because they could not be read. */
  unread: number;
  value: string;
  onChange(name: string): void;
  error: { message?: string | undefined } | undefined;
  searchRef: React.Ref<HTMLInputElement>;
};

/** A subagent or a skill from the catalog. The chosen one has a check mark and is shown next to the list. */
export function CatalogPicker({ kind, entries, used, unread, value, onChange, error, searchRef }: CatalogPickerProps) {
  const { t } = useTranslation("team");
  const [search, setSearch] = React.useState("");
  const errorId = React.useId();
  const chosen = entries.find((entry) => entry.name === value);
  const skipped = unread > 0 ? <p className="text-small p-4">{t("picker.unread", { total: unread })}</p> : null;
  const isAgent = kind === CatalogKind.AGENT;

  if (entries.length === 0) {
    return (
      <div className="overflow-y-auto">
        <Empty>
          <EmptyHeader>
            <EmptyTitle>{isAgent ? t("picker.noAgents") : t("picker.noSkills")}</EmptyTitle>
            <EmptyDescription>{t("picker.noneHint")}</EmptyDescription>
          </EmptyHeader>
        </Empty>
        <FieldError className="text-center" errors={[error]} />
        {skipped}
      </div>
    );
  }

  return (
    <div className="-mx-4 -mb-4 min-h-0 overflow-y-auto sm:grid sm:h-112 sm:grid-cols-2 sm:overflow-hidden">
      <div className="border-border flex min-h-0 flex-col sm:border-e">
        <Command
          className="min-h-0 flex-1 rounded-none bg-transparent"
          /** Only where the list starts: a search moves it, and that must not choose anything. */
          defaultValue={value}
          label={isAgent ? t("baseKinds.agent") : t("baseKinds.skill")}
          shouldFilter={false}
        >
          <CommandInput
            aria-describedby={error ? errorId : undefined}
            aria-invalid={Boolean(error)}
            onValueChange={setSearch}
            placeholder={
              isAgent
                ? t("picker.searchAgents", { count: entries.length })
                : t("picker.searchSkills", { count: entries.length })
            }
            ref={searchRef}
            value={search}
          />
          <FieldError className="px-3 pt-2" errors={[error]} id={errorId} />
          <CommandList className="max-sm:max-h-64 sm:max-h-none sm:flex-1">
            <CommandEmpty>{t("picker.noMatch")}</CommandEmpty>
            {groupEntries(entries, search).map((group) => (
              <CommandGroup heading={group.heading} key={group.heading}>
                {group.entries.map(({ description, name }) => (
                  <CommandItem data-checked={name === value} key={name} onSelect={onChange} value={name}>
                    <div className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate font-medium">{shortName(name)}</span>
                      <span className="text-small truncate">{description}</span>
                    </div>
                    {used.includes(name) ? <span className="text-small shrink-0">{t("picker.used")}</span> : null}
                    {name === value ? <span className="sr-only">{t("picker.chosen")}</span> : null}
                  </CommandItem>
                ))}
              </CommandGroup>
            ))}
          </CommandList>
        </Command>
        {skipped}
      </div>
      <div className="border-border flex flex-col gap-4 p-4 max-sm:border-t empty:max-sm:hidden sm:overflow-y-auto">
        {chosen ? <Preview entry={chosen} /> : null}
      </div>
    </div>
  );
}
