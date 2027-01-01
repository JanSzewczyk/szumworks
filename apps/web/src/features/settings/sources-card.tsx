import {
  Alert,
  AlertDescription,
  AlertTitle,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Item,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle
} from "@szum-tech/design-system";
import { type AgentCatalog, CatalogKind } from "@szumworks/shared";
import { CircleAlertIcon } from "lucide-react";

import { ui } from "~/i18n/index.ts";

type SourcesCardProps = {
  catalog: AgentCatalog;
};

export function SourcesCard({ catalog }: SourcesCardProps) {
  const text = ui().settings.sources;

  return (
    <Card>
      <CardHeader>
        <CardTitle>{text.title}</CardTitle>
        <CardDescription>{text.hint}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {catalog.sources.length === 0 ? (
          <p className="text-mute">{text.none}</p>
        ) : (
          <ItemGroup className="gap-2">
            {catalog.sources.map((source) => {
              const own = catalog.entries.filter(
                (entry) => entry.source === source.source && entry.origin === source.origin
              );
              const agents = own.filter((entry) => entry.kind === CatalogKind.AGENT).length;
              return (
                <Item key={source.folder} variant="outline">
                  <ItemContent>
                    <ItemTitle>
                      {text.kinds[source.source]}: {source.origin}
                    </ItemTitle>
                    <ItemDescription>
                      {source.folder} · {text.counts(agents, own.length - agents)}
                    </ItemDescription>
                  </ItemContent>
                </Item>
              );
            })}
          </ItemGroup>
        )}
        {catalog.errors.length > 0 ? (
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
        ) : null}
      </CardContent>
    </Card>
  );
}
