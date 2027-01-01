import {
  Button,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemTitle,
  Switch,
  toast
} from "@szum-tech/design-system";
import { formatDateTime } from "@szumworks/shared/i18n/language";
import type { Result } from "@szumworks/shared/lib/service-error";
import type {
  AutomaticMerge,
  Autonomy,
  ProjectAutonomy,
  ProjectAutonomyInput
} from "@szumworks/shared/schemas/autonomy";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import * as React from "react";
import { useTranslation } from "react-i18next";
import { queries, queryClient, unwrap } from "~/api/queries";
import { FieldRow } from "~/components/ui/field-row";
import { NumberField } from "~/components/ui/text-fields";
import { configureAutonomy, switchAutonomy } from "~/features/autonomy/api/autonomy";

import { SettingsLoading } from "./settings-loading";
import { SettingsSection } from "./settings-section";

type ProjectLevelProps = {
  project: ProjectAutonomy;
  pending: boolean;
  onConfigure(input: ProjectAutonomyInput): void;
};

/** Level 2 of one project: every condition with the reason it is or is not met, and the switch. */
function ProjectLevel({ project, pending, onConfigure }: ProjectLevelProps) {
  const { t } = useTranslation("settings");
  const id = React.useId();
  /** Nothing until the user types, so a saved number is always the one on screen. */
  const [typed, setTyped] = React.useState<number | null>(null);
  const required = typed ?? project.required;
  const { conditions, isEnabled, lowered, projectName } = project;
  const isReady = conditions.every(({ isMet }) => isMet);

  return (
    <div className="flex flex-col gap-4 py-4">
      <FieldRow controlId={id} label={t("autonomy.project", { project: projectName })}>
        {/* Switching off always works. */}
        <Switch
          checked={isEnabled}
          disabled={pending || !(isEnabled || isReady)}
          id={id}
          onCheckedChange={(next) => onConfigure({ isEnabled: next, required: project.required })}
        />
      </FieldRow>
      {lowered ? (
        <p className="text-body-sm">
          {t(`autonomy.lowered.${lowered.reason}`, { date: formatDateTime(lowered.at, "short") })}{" "}
          <Link className="text-primary-text" params={{ runId: lowered.runId }} to="/runs/$runId">
            {t("autonomy.cause")}
          </Link>
        </p>
      ) : null}
      <ul className="flex flex-col gap-2">
        {conditions.map(({ condition, isMet, text }) => (
          <li className="text-body-sm flex flex-wrap justify-between gap-x-8" key={condition}>
            <span className="wrap-anywhere">{text}</span>
            <span className={isMet ? "text-muted-foreground" : "font-medium"}>
              {isMet ? t("autonomy.met") : t("autonomy.notMet")}
            </span>
          </li>
        ))}
      </ul>
      <form
        className="flex flex-wrap items-end gap-4"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          onConfigure({ isEnabled, required });
        }}
      >
        <div className="w-96 max-w-full">
          <NumberField
            label={t("autonomy.requiredOf", { project: projectName })}
            onValueChange={setTyped}
            value={required}
          />
        </div>
        <Button disabled={Object.is(required, project.required) || pending} type="submit" variant="outline">
          {t("autonomy.save")}
        </Button>
      </form>
    </div>
  );
}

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
  autonomy: Autonomy;
  pending: boolean;
  onConfigure(projectId: string, input: ProjectAutonomyInput): void;
  onSwitch(isAllowed: boolean): void;
};

export function AutonomySettings({ autonomy, pending, onConfigure, onSwitch }: AutonomySettingsProps) {
  const { t } = useTranslation("settings");
  const id = React.useId();

  return (
    <>
      <SettingsSection hint={t("autonomy.hint")} title={t("autonomy.title")}>
        <FieldRow controlId={id} description={t("autonomy.allowedHint")} label={t("autonomy.allowed")}>
          <Switch checked={autonomy.isAllowed} disabled={pending} id={id} onCheckedChange={onSwitch} />
        </FieldRow>
        {autonomy.projects.length === 0 ? <p className="text-mute py-4">{t("autonomy.noProjects")}</p> : null}
        {autonomy.projects.map((project) => (
          <ProjectLevel
            key={project.projectId}
            onConfigure={(input) => onConfigure(project.projectId, input)}
            pending={pending}
            project={project}
          />
        ))}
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
  const { data, error } = useQuery({ ...queries.autonomy(), refetchOnMount: "always" });
  const change = useMutation({
    mutationFn: (request: () => Promise<Result<unknown>>) => unwrap(request()),
    onError: (refused) => toast.error(refused.message),
    onSettled: () => queryClient.invalidateQueries({ queryKey: queries.autonomy().queryKey })
  });

  return data ? (
    <AutonomySettings
      autonomy={data}
      onConfigure={(projectId, input) => change.mutate(() => configureAutonomy(projectId, input))}
      onSwitch={(isAllowed) => change.mutate(() => switchAutonomy(isAllowed))}
      pending={change.isPending}
    />
  ) : (
    <SettingsLoading error={error} failed={t("autonomy.failed")} title={t("autonomy.title")} />
  );
}
