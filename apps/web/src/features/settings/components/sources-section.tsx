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
import type { AgentCatalog } from "@szumworks/shared/schemas/agent-catalog";
import { CatalogKind } from "@szumworks/shared/types/agent-catalog";
import { CircleAlertIcon } from "lucide-react";
import { useTranslation } from "react-i18next";

import { SettingsSection } from "./settings-section";

type SourcesSectionProps = {
  catalog: AgentCatalog;
};

export function SourcesSection({ catalog }: SourcesSectionProps) {
  const { t } = useTranslation("settings");

  return (
    <SettingsSection hint={t("sources.hint")} title={t("sources.title")}>
      {catalog.sources.length === 0 ? <p className="text-mute py-4">{t("sources.none")}</p> : null}
      {catalog.sources.map((source) => {
        const own = catalog.entries.filter((entry) => entry.source === source.source && entry.origin === source.origin);
        const agents = own.filter((entry) => entry.kind === CatalogKind.AGENT).length;
        return (
          /** `Item` has its own border, so the line between rows goes on a wrapper. */
          <div className="py-4" key={source.folder}>
            <Item className="border-0 p-0">
              <ItemContent>
                <ItemTitle>
                  {t(`sources.kinds.${source.source}`)}: {source.origin}
                </ItemTitle>
                <ItemDescription className="break-all">{source.folder}</ItemDescription>
              </ItemContent>
              <ItemActions className="text-muted-foreground">
                {t("sources.counts", { agents, skills: own.length - agents })}
              </ItemActions>
            </Item>
          </div>
        );
      })}
      {catalog.errors.length > 0 ? (
        <div className="py-4">
          <Alert>
            <CircleAlertIcon />
            <AlertTitle>{t("sources.invalidHeaders", { total: catalog.errors.length })}</AlertTitle>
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
