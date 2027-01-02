import { Tabs, TabsContent, TabsList, TabsTrigger } from "@szum-tech/design-system";
import { useIsMobile } from "@szum-tech/design-system/hooks";
import { BotIcon, DatabaseIcon, FactoryIcon, SlidersHorizontalIcon, WorkflowIcon } from "lucide-react";
import { useTranslation } from "react-i18next";

import { useFactory } from "~/features/factory";
import { ProjectsFolderSetting, useProfiles } from "~/features/projects";
import { useAgentCatalog, useMemberDefaults } from "~/features/team";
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
import { useLanguageSetting } from "../queries/use-language-setting";
import { useSystemStatus } from "../queries/use-system-status";
import { parseSettingsGroup, SettingsGroup } from "../utils/settings-group";

type SettingsPageProps = {
  group: SettingsGroup;
  onGroupChange(group: SettingsGroup): void;
};

export function SettingsPage({ group, onGroupChange }: SettingsPageProps) {
  const { t } = useTranslation(["settings", "common"]);
  const status = useSystemStatus();
  const profiles = useProfiles();
  const limits = useMemberDefaults();
  const catalog = useAgentCatalog();
  const factory = useFactory();
  const { language } = useLanguageSetting();
  const isMobile = useIsMobile();
  const groups = [
    {
      content: (
        <>
          <SettingsSection title={t("groups.general")}>
            <ThemeRow />
            <LanguageRow choice={language} />
          </SettingsSection>
          <SettingsSection title={t("common:projects")}>
            <ProjectsFolderSetting />
          </SettingsSection>
        </>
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
