import { Tabs, TabsContent, TabsList, TabsTrigger } from "@szum-tech/design-system";
import type { AgentCatalog, Limits, Profile, SystemStatus } from "@szumworks/shared";
import { BotIcon, DatabaseIcon, SlidersHorizontalIcon } from "lucide-react";

import { ui } from "~/i18n/index.ts";

import { DataCard } from "./data-card.tsx";
import { LanguageCard } from "./language-card.tsx";
import { LimitsCard } from "./limits-card.tsx";
import { ProfilesCard } from "./profiles-card.tsx";
import { parseSettingsGroup, SettingsGroup } from "./settings-group.ts";
import { SourcesCard } from "./sources-card.tsx";
import { ThemeCard } from "./theme-card.tsx";

type SettingsPageProps = {
  status: SystemStatus;
  profiles: Array<Profile>;
  limits: Limits;
  catalog: AgentCatalog;
  group: SettingsGroup;
  onGroupChange(group: SettingsGroup): void;
};

export function SettingsPage({ status, profiles, limits, catalog, group, onGroupChange }: SettingsPageProps) {
  const text = ui().settings;
  const groups = [
    {
      content: (
        <>
          <ThemeCard />
          <LanguageCard />
        </>
      ),
      icon: SlidersHorizontalIcon,
      value: SettingsGroup.GENERAL
    },
    {
      content: (
        <>
          <LimitsCard limits={limits} />
          <ProfilesCard profiles={profiles} />
          <SourcesCard catalog={catalog} />
        </>
      ),
      icon: BotIcon,
      value: SettingsGroup.TEAM
    },
    { content: <DataCard status={status} />, icon: DatabaseIcon, value: SettingsGroup.DATA }
  ];

  return (
    <>
      <h1 className="text-heading-h1">{text.title}</h1>
      <Tabs className="gap-6" onValueChange={(value) => onGroupChange(parseSettingsGroup(value))} value={group}>
        <TabsList variant="line">
          {groups.map((item) => (
            <TabsTrigger key={item.value} value={item.value}>
              <item.icon className="max-sm:hidden" />
              {text.groups[item.value]}
            </TabsTrigger>
          ))}
        </TabsList>
        {groups.map((item) => (
          /** Kept mounted, so changing the tab does not drop what was typed and not saved. */
          <TabsContent
            className="flex flex-col gap-6 data-[state=inactive]:hidden"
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
