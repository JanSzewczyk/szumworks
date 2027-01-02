import { Button, Item, ItemActions, ItemContent, ItemDescription, ItemTitle } from "@szum-tech/design-system";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";

import { SettingsSection } from "./settings-section";

type BuiltInRowProps = {
  name: string;
  hint: string;
  page: "/team/foreman" | "/team/guard";
  /** Tells the link of a row from that of the other. */
  label: string;
};

function BuiltInRow({ name, hint, page, label }: BuiltInRowProps) {
  const { t } = useTranslation("settings");

  return (
    <div className="py-4">
      <Item className="border-0 p-0">
        <ItemContent>
          <ItemTitle>{name}</ItemTitle>
          <ItemDescription>{hint}</ItemDescription>
        </ItemContent>
        <ItemActions>
          <Button asChild size="sm" variant="outline">
            <Link aria-label={label} search={{ tab: "config" }} to={page}>
              {t("builtIn.configure")}
            </Link>
          </Button>
        </ItemActions>
      </Item>
    </div>
  );
}

/** The built-ins are set on their own pages; whoever looks for that here finds the way. */
export function BuiltInSection() {
  const { t } = useTranslation("settings");

  return (
    <SettingsSection title={t("builtIn.title")}>
      <BuiltInRow
        hint={t("builtIn.foremanHint")}
        label={t("builtIn.configureForeman")}
        name={t("builtIn.foreman")}
        page="/team/foreman"
      />
      <BuiltInRow
        hint={t("builtIn.guardHint")}
        label={t("builtIn.configureGuard")}
        name={t("builtIn.guard")}
        page="/team/guard"
      />
    </SettingsSection>
  );
}
