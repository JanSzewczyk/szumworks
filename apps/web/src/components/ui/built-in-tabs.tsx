import { Tabs, TabsContent, TabsList, TabsTrigger } from "@szum-tech/design-system";
import type * as React from "react";
import { useTranslation } from "react-i18next";

import { BUILT_IN_TABS, type BuiltInTab, parseBuiltInTab } from "~/utils/built-in-tab";

type BuiltInTabsProps = {
  tab: BuiltInTab;
  onTabChange(tab: BuiltInTab): void;
  overview: React.ReactNode;
  config: React.ReactNode;
};

/** What a built-in agent does, and how it is set. */
export function BuiltInTabs({ tab, onTabChange, overview, config }: BuiltInTabsProps) {
  const { t } = useTranslation("common");

  return (
    <Tabs className="gap-8" onValueChange={(next) => onTabChange(parseBuiltInTab(next))} value={tab}>
      <TabsList className="border-border w-full justify-start border-b" variant="line">
        {BUILT_IN_TABS.map((item) => (
          <TabsTrigger className="flex-none" key={item} value={item}>
            {t(`builtIn.tabs.${item}`)}
          </TabsTrigger>
        ))}
      </TabsList>
      <TabsContent className="flex flex-col gap-6" value="overview">
        {overview}
      </TabsContent>
      {/* Kept mounted, so changing the tab does not drop what was typed and not saved. */}
      <TabsContent className="flex flex-col gap-10 data-[state=inactive]:hidden" forceMount value="config">
        {config}
      </TabsContent>
    </Tabs>
  );
}
