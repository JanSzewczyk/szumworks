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
import { type AgentCatalog, CatalogKind, CatalogSource } from "@szumworks/shared";
import { CircleAlertIcon } from "lucide-react";

const SOURCE_LABELS: Record<CatalogSource, string> = {
  [CatalogSource.PLUGIN]: "Wtyczki",
  [CatalogSource.USER]: "Użytkownik",
  [CatalogSource.PROJECT]: "Projekt"
};

type SourcesCardProps = {
  catalog: AgentCatalog;
};

export function SourcesCard({ catalog }: SourcesCardProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Źródła agentów</CardTitle>
        <CardDescription>
          Repozytoria wtyczek dodane w Claude Code z folderu, ~/.claude i folder .claude każdego projektu.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {catalog.sources.length === 0 ? (
          <p className="text-mute">Nie znaleziono żadnego źródła.</p>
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
                      {SOURCE_LABELS[source.source]}: {source.origin}
                    </ItemTitle>
                    <ItemDescription>
                      {source.folder} · agenci: {agents}, skille: {own.length - agents}
                    </ItemDescription>
                  </ItemContent>
                </Item>
              );
            })}
          </ItemGroup>
        )}
        {catalog.errors.length > 0 ? (
          <Alert variant="destructive">
            <CircleAlertIcon />
            <AlertTitle>Pliki z błędami ({catalog.errors.length})</AlertTitle>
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
