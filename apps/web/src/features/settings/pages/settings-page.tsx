import { Tabs, TabsContent, TabsList, TabsTrigger } from "@szum-tech/design-system";
import { useIsMobile } from "@szum-tech/design-system/hooks";
import type { Language } from "@szumworks/shared/i18n/language";
import type { AgentCatalog } from "@szumworks/shared/schemas/agent-catalog";
import type { FactoryState } from "@szumworks/shared/schemas/factory";
import type { Profile } from "@szumworks/shared/schemas/profile";
import type { SystemStatus } from "@szumworks/shared/schemas/system-status";
import type { Limits } from "@szumworks/shared/schemas/team";
import { BotIcon, DatabaseIcon, FactoryIcon, SlidersHorizontalIcon, WorkflowIcon } from "lucide-react";
import { useTranslation } from "react-i18next";

import { AutonomySection } from "../components/autonomy-section";
import { ContainerSection } from "../components/container-section";
import { DataSection } from "../components/data-section";
import { DiscoverySection } from "../components/discovery-section";
import { FactorySection } from "../components/factory-section";
import { LanguageRow } from "../components/language-row";
import { LimitsSection } from "../components/limits-section";
import { ProfilesSection } from "../components/profiles-section";
import { SettingsSection } from "../components/settings-section";
import { SourcesSection } from "../components/sources-section";
import { ThemeRow } from "../components/theme-row";
import { parseSettingsGroup, SettingsGroup } from "../utils/settings-group";

type SettingsPageProps = {
  status: SystemStatus;
  profiles: Array<Profile>;
  limits: Limits;
  factory: FactoryState;
  catalog: AgentCatalog;
  /** `null` follows the browser. */
  language: Language | null;
  group: SettingsGroup;
  onGroupChange(group: SettingsGroup): void;
};

export function SettingsPage({
  status,
  profiles,
  limits,
  factory,
  catalog,
  language,
  group,
  onGroupChange
}: SettingsPageProps) {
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
    { content: <FactorySection factory={factory} />, icon: FactoryIcon, value: SettingsGroup.FACTORY },
    {
      content: (
        <>
          <AutonomySection />
          <DiscoverySection />
          <ContainerSection />
        </>
      ),
      icon: WorkflowIcon,
      value: SettingsGroup.AUTONOMY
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
        <TabsList
          className="max-md:max-w-full max-md:justify-start max-md:overflow-x-auto max-md:overflow-y-hidden md:sticky md:top-18 md:w-48 md:shrink-0 md:self-start"
          variant="line"
        >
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
