import { Item, ItemActions, ItemContent, ItemDescription, ItemTitle, Switch } from "@szum-tech/design-system";
import { formatDateTime } from "@szumworks/shared/i18n/language";
import type { AutomaticMerge, Autonomy } from "@szumworks/shared/schemas/autonomy";
import { Link } from "@tanstack/react-router";
import * as React from "react";
import { useTranslation } from "react-i18next";
import { FieldRow } from "~/components/ui/field-row";
import { useAutonomy, useChangeAutonomy } from "~/features/autonomy";

import { SettingsLoading } from "./settings-loading";
import { SettingsSection } from "./settings-section";

type MergeRowProps = { merge: AutomaticMerge };

/** A merge nobody was asked about, with everything it was decided on. */
function MergeRow({ merge: { facts, mergedAt, projectName, runId, title } }: MergeRowProps) {
  const { t } = useTranslation("settings");

  return (
    <div className="py-4">
      <Item className="border-0 p-0">
        <ItemContent>
          <ItemTitle className="wrap-anywhere">
            <Link className="text-primary-text" params={{ runId }} to="/runs/$runId">
              {projectName}: {title}
            </Link>
          </ItemTitle>
          <ItemDescription className="line-clamp-none wrap-anywhere">
            {t("autonomy.facts", {
              approvals: facts.approvals,
              commands: facts.gateCommands.join(", "),
              commit: facts.commit.slice(0, 7),
              packages: facts.packages.map(({ from, name, to }) => `${name} ${from} → ${to}`).join(", "),
              protection: facts.protection,
              required: facts.required
            })}
          </ItemDescription>
        </ItemContent>
        <ItemActions className="text-mute">{formatDateTime(mergedAt, "short")}</ItemActions>
      </Item>
    </div>
  );
}

type AutonomySettingsProps = {
  autonomy: Pick<Autonomy, "isAllowed" | "merges">;
  pending: boolean;
  onSwitch(isAllowed: boolean): void;
};

/** What holds for all projects; each project has the rest in its configuration. */
export function AutonomySettings({ autonomy, pending, onSwitch }: AutonomySettingsProps) {
  const { t } = useTranslation("settings");
  const id = React.useId();

  return (
    <>
      <SettingsSection hint={t("autonomy.hint")} title={t("autonomy.title")}>
        <FieldRow controlId={id} description={t("autonomy.allowedHint")} label={t("autonomy.allowed")}>
          <Switch checked={autonomy.isAllowed} disabled={pending} id={id} onCheckedChange={onSwitch} />
        </FieldRow>
      </SettingsSection>
      <SettingsSection title={t("autonomy.merges")}>
        {autonomy.merges.length === 0 ? <p className="text-mute py-4">{t("autonomy.noMerges")}</p> : null}
        {autonomy.merges.map((merge) => (
          <MergeRow key={merge.runId} merge={merge} />
        ))}
      </SettingsSection>
    </>
  );
}

export function AutonomySection() {
  const { t } = useTranslation("settings");
  const { data, error } = useAutonomy();
  const change = useChangeAutonomy();

  return data ? (
    <AutonomySettings
      autonomy={data}
      onSwitch={(isAllowed) => change.mutate({ isAllowed, type: "switch" })}
      pending={change.isPending}
    />
  ) : (
    <SettingsLoading error={error} failed={t("autonomy.failed")} title={t("autonomy.title")} />
  );
}
