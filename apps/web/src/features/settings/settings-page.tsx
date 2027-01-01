import { Tabs, TabsContent, TabsList, TabsTrigger } from "@szum-tech/design-system";
import { useIsMobile } from "@szum-tech/design-system/hooks";
import type { AgentCatalog, Language, Limits, Profile, SystemStatus } from "@szumworks/shared";
import { BotIcon, DatabaseIcon, SlidersHorizontalIcon } from "lucide-react";
import { useTranslation } from "react-i18next";

import { DataSection } from "./data-section.tsx";
import { LanguageRow } from "./language-row.tsx";
import { LimitsSection } from "./limits-section.tsx";
import { ProfilesSection } from "./profiles-section.tsx";
import { parseSettingsGroup, SettingsGroup } from "./settings-group.ts";
import { SettingsSection } from "./settings-section.tsx";
import { SourcesSection } from "./sources-section.tsx";
import { ThemeRow } from "./theme-row.tsx";

type SettingsPageProps = {
  status: SystemStatus;
  profiles: Array<Profile>;
  limits: Limits;
  catalog: AgentCatalog;
  /** `null` follows the browser. */
  language: Language | null;
  group: SettingsGroup;
  onGroupChange(group: SettingsGroup): void;
};

export function SettingsPage({ status, profiles, limits, catalog, language, group, onGroupChange }: SettingsPageProps) {
  const { t } = useTranslation("settings");
  const isMobile = useIsMobile();
  const groups = [
    {
      content: (
        <SettingsSection title={t("groups.general")}>
          <ThemeRow />
          <LanguageRow choice={language} />
        </SettingsSection>
      ),
      icon: SlidersHorizontalIcon,
      value: SettingsGroup.GENERAL
    },
    {
      content: (
        <>
          <LimitsSection limits={limits} />
          <ProfilesSection profiles={profiles} />
          <SourcesSection catalog={catalog} />
        </>
      ),
      icon: BotIcon,
      value: SettingsGroup.TEAM
    },
    { content: <DataSection status={status} />, icon: DatabaseIcon, value: SettingsGroup.DATA }
  ];

  return (
    <>
      <h1 className="text-heading-h1">{t("title")}</h1>
      <Tabs
        className="gap-6 md:gap-12"
        onValueChange={(value) => onGroupChange(parseSettingsGroup(value))}
        orientation={isMobile ? "horizontal" : "vertical"}
        value={group}
      >
        <TabsList className="md:sticky md:top-18 md:w-48 md:shrink-0 md:self-start" variant="line">
          {groups.map((item) => (
            <TabsTrigger key={item.value} value={item.value}>
              <item.icon className="max-sm:hidden" />
              {t(`groups.${item.value}`)}
            </TabsTrigger>
          ))}
        </TabsList>
        {groups.map((item) => (
          /** Kept mounted, so changing the tab does not drop what was typed and not saved. */
          <TabsContent
            className="flex max-w-3xl min-w-0 flex-col gap-12 data-[state=inactive]:hidden"
            forceMount
            key={item.value}
            value={item.value}
          >
            {item.content}
          </TabsContent>
        ))}
      </Tabs>
    </>
  );
}
