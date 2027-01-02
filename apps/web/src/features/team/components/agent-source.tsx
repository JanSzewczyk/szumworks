import { Tabs, TabsContent, TabsList, TabsTrigger } from "@szum-tech/design-system";
import { BaseKind } from "@szumworks/shared/types/team";
import type * as React from "react";
import { useTranslation } from "react-i18next";

import { FormDialogBody } from "~/components/ui/form-dialog";
import { BASE_KIND_ORDER } from "../constants/labels";
import { CatalogPicker, type CatalogPickerProps } from "./catalog-picker";

/** Chosen from the catalog, and not written by the user. */
export function isFromCatalog(kind: BaseKind): kind is "agent" | "skill" {
  return kind === BaseKind.AGENT || kind === BaseKind.SKILL;
}

type AgentSourceProps = {
  kind: BaseKind;
  onKindChange(kind: BaseKind): void;
  /** The tab that is on. */
  tabRef: React.Ref<HTMLButtonElement>;
  picker: Omit<CatalogPickerProps, "kind">;
  /** The settings: an agent that is not from the catalog has nothing to choose before them. */
  children: React.ReactNode;
};

/** What an agent is made from. */
export function AgentSource({ kind, onKindChange, tabRef, picker, children }: AgentSourceProps) {
  const { t } = useTranslation("team");

  return (
    <Tabs className="-mt-4 min-h-0 min-w-0 gap-0" onValueChange={(next) => onKindChange(next as BaseKind)} value={kind}>
      <TabsList
        className="border-border -mx-4 w-auto justify-start overflow-x-auto overflow-y-hidden border-b px-2"
        variant="line"
      >
        {BASE_KIND_ORDER.map((item) => (
          <TabsTrigger className="flex-none" key={item} ref={item === kind ? tabRef : null} value={item}>
            {t(`baseKinds.${item}`)}
          </TabsTrigger>
        ))}
      </TabsList>
      {BASE_KIND_ORDER.map((item) => (
        <TabsContent className="flex min-h-0 flex-col" key={item} value={item}>
          {isFromCatalog(item) ? (
            <CatalogPicker {...picker} kind={item} />
          ) : (
            <div className="flex min-h-0 flex-col pt-4">
              <FormDialogBody>{children}</FormDialogBody>
            </div>
          )}
        </TabsContent>
      ))}
    </Tabs>
  );
}
