import { Button, Item, ItemActions, ItemContent, ItemDescription, ItemTitle } from "@szum-tech/design-system";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";

import { SettingsSection } from "./settings-section";

/** The built-ins are set on their own pages; whoever looks for that here finds the way. */
export function BuiltInSection() {
  const { t } = useTranslation("settings");

  return (
    <SettingsSection title={t("builtIn.title")}>
      <div className="py-4">
        <Item className="border-0 p-0">
          <ItemContent>
            <ItemTitle>{t("builtIn.foreman")}</ItemTitle>
            <ItemDescription>{t("builtIn.foremanHint")}</ItemDescription>
          </ItemContent>
          <ItemActions>
            <Button asChild size="sm" variant="outline">
              <Link aria-label={t("builtIn.configureForeman")} search={{ tab: "config" }} to="/team/foreman">
                {t("builtIn.configure")}
              </Link>
            </Button>
          </ItemActions>
        </Item>
      </div>
    </SettingsSection>
  );
}
