import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  FieldGroup,
  Switch
} from "@szum-tech/design-system";
import { formatDateTime } from "@szumworks/shared/i18n/language";
import type { ProjectAutonomy, ProjectAutonomyInput } from "@szumworks/shared/schemas/autonomy";
import { Link } from "@tanstack/react-router";
import * as React from "react";
import { useTranslation } from "react-i18next";

import { FieldRow } from "~/components/ui/field-row";
import { NumberField } from "~/components/ui/text-fields";
import { useAutonomy, useChangeAutonomy } from "~/features/autonomy";
import { CardLoading } from "./card-loading";

type ProjectMergingProps = {
  project: ProjectAutonomy;
  /** The switch over all projects, which is in the settings. */
  isAllowed: boolean;
  pending: boolean;
  onConfigure(input: ProjectAutonomyInput): void;
};

/** Level 2 of one project: every condition with the reason it is or is not met, and the switch. */
export function ProjectMerging({ project, isAllowed, pending, onConfigure }: ProjectMergingProps) {
  const { t } = useTranslation("projects");
  const id = React.useId();
  /** Nothing until the user types, so a saved number is always the one on screen. */
  const [typed, setTyped] = React.useState<number | null>(null);
  const required = typed ?? project.required;
  const { conditions, isEnabled, lowered } = project;
  const isReady = conditions.every(({ isMet }) => isMet);

  return (
    <div className="flex flex-col gap-4">
      <FieldGroup>
        <FieldRow controlId={id} label={t("merging.enabled")}>
          {/* Switching off always works. */}
          <Switch
            checked={isEnabled}
            disabled={pending || !(isEnabled || isReady)}
            id={id}
            onCheckedChange={(next) => onConfigure({ isEnabled: next, required: project.required })}
          />
        </FieldRow>
      </FieldGroup>
      {isAllowed ? null : (
        <p className="text-body-sm">
          {t("merging.heldForAll")}{" "}
          <Link className="text-primary-text" search={{ group: "autonomy" }} to="/settings">
            {t("merging.openSettings")}
          </Link>
        </p>
      )}
      {lowered ? (
        <p className="text-body-sm">
          {t(`merging.lowered.${lowered.reason}`, { date: formatDateTime(lowered.at, "short") })}{" "}
          <Link className="text-primary-text" params={{ runId: lowered.runId }} to="/runs/$runId">
            {t("merging.cause")}
          </Link>
        </p>
      ) : null}
      <ul className="flex flex-col gap-2">
        {conditions.map(({ condition, isMet, text }) => (
          <li className="text-body-sm flex justify-between gap-4" key={condition}>
            <span className="min-w-0 wrap-anywhere">{text}</span>
            <span className={isMet ? "text-muted-foreground shrink-0" : "shrink-0 font-medium"}>
              {isMet ? t("merging.met") : t("merging.notMet")}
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
        <div className="min-w-0 flex-1 basis-60">
          <NumberField label={t("merging.required")} onValueChange={setTyped} value={required} />
        </div>
        <Button disabled={Object.is(required, project.required) || pending} type="submit" variant="outline">
          {t("merging.save")}
        </Button>
      </form>
    </div>
  );
}

export function MergingCard({ projectId }: { projectId: string }) {
  const { t } = useTranslation("projects");
  const { data, error } = useAutonomy();
  const change = useChangeAutonomy();
  const own = data?.projects.find((item) => item.projectId === projectId);

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("merging.title")}</CardTitle>
        <CardDescription>{t("merging.about")}</CardDescription>
      </CardHeader>
      <CardContent>
        {data && own ? (
          <ProjectMerging
            isAllowed={data.isAllowed}
            onConfigure={(input) => change.mutate({ input, projectId, type: "configure" })}
            pending={change.isPending}
            project={own}
          />
        ) : (
          <CardLoading error={error} failed={t("merging.failed")} />
        )}
      </CardContent>
    </Card>
  );
}
