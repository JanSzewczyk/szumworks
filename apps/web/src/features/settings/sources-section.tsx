import {
  Alert,
  AlertDescription,
  AlertTitle,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemTitle
} from "@szum-tech/design-system";
import { type AgentCatalog, CatalogKind } from "@szumworks/shared";
import { CircleAlertIcon } from "lucide-react";

import { ui } from "~/i18n/index.ts";

import { SettingsSection } from "./settings-section.tsx";

type SourcesSectionProps = {
  catalog: AgentCatalog;
};

export function SourcesSection({ catalog }: SourcesSectionProps) {
  const text = ui().settings.sources;

  return (
    <SettingsSection hint={text.hint} title={text.title}>
      {catalog.sources.length === 0 ? <p className="text-mute py-4">{text.none}</p> : null}
      {catalog.sources.map((source) => {
        const own = catalog.entries.filter((entry) => entry.source === source.source && entry.origin === source.origin);
        const agents = own.filter((entry) => entry.kind === CatalogKind.AGENT).length;
        return (
          /** `Item` has its own border, so the line between rows goes on a wrapper. */
          <div className="py-4" key={source.folder}>
            <Item className="border-0 p-0">
              <ItemContent>
                <ItemTitle>
                  {text.kinds[source.source]}: {source.origin}
                </ItemTitle>
                <ItemDescription className="break-all">{source.folder}</ItemDescription>
              </ItemContent>
              <ItemActions className="text-muted-foreground">{text.counts(agents, own.length - agents)}</ItemActions>
            </Item>
          </div>
        );
      })}
      {catalog.errors.length > 0 ? (
        <div className="py-4">
          <Alert>
            <CircleAlertIcon />
            <AlertTitle>{text.invalidHeaders(catalog.errors.length)}</AlertTitle>
            <AlertDescription>
              <ul>
                {catalog.errors.map((error) => (
                  <li className="break-all" key={error.file}>
                    {error.file}: {error.message}
                  </li>
                ))}
              </ul>
            </AlertDescription>
          </Alert>
        </div>
      ) : null}
    </SettingsSection>
  );
}
