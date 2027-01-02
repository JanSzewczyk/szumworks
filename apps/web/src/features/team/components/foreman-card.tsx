import {
  Avatar,
  AvatarFallback,
  Button,
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
  Field,
  FieldLabel,
  Switch
} from "@szum-tech/design-system";
import type { FactoryState, Service } from "@szumworks/shared/schemas/factory";
import type { Project } from "@szumworks/shared/schemas/project";
import { LineKind } from "@szumworks/shared/types/project";
import { Link } from "@tanstack/react-router";
import * as React from "react";
import { Trans, useTranslation } from "react-i18next";

/** Discovery has nothing the foreman could start yet. */
const SERVED_LINES = [LineKind.MAINTENANCE, LineKind.FEATURES] as const;

type ForemanCardProps = {
  factory: FactoryState;
  project: Pick<Project, "enabled" | "lines">;
  pending: boolean;
  onChange(service: Service): void;
};

/** The second built-in member: fixed rules, no model. One for the whole factory, shown in every project. */
export function ForemanCard({ factory, project, pending, onChange }: ForemanCardProps) {
  const { t } = useTranslation(["team", "tasks"]);
  const id = React.useId();
  const { limits } = factory;
  const service: Service = {
    enabled: project.enabled,
    lines: {
      discovery: project.lines.discovery.enabled,
      features: project.lines.features.enabled,
      maintenance: project.lines.maintenance.enabled
    }
  };

  return (
    <Card>
      <CardHeader className="flex items-center gap-3">
        <Avatar size="lg">
          <AvatarFallback>{t("foreman.initials")}</AvatarFallback>
        </Avatar>
        <div className="flex flex-col">
          <CardTitle>
            <Link className="hover:underline" to="/team/foreman">
              {t("foreman.title")}
            </Link>
          </CardTitle>
          <span className="text-mute">{t("foreman.hint")}</span>
        </div>
        <CardAction className="ml-auto">
          <Switch
            aria-label={t("foreman.enabled")}
            checked={service.enabled}
            disabled={pending}
            onCheckedChange={(enabled) => onChange({ ...service, enabled })}
          />
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {service.enabled ? null : <p className="text-body-sm">{t("foreman.projectOff")}</p>}
        {service.enabled && !factory.enabled ? (
          <p className="text-body-sm">
            <Trans
              components={{ foremanLink: <Link className="text-primary-text hover:underline" to="/team/foreman" /> }}
              i18nKey="foreman.factoryOff"
              t={t}
            />
          </p>
        ) : null}
        {SERVED_LINES.map((line) => (
          <Field key={line} orientation="horizontal">
            <Switch
              checked={service.lines[line]}
              disabled={pending || !service.enabled}
              id={`${id}-${line}`}
              onCheckedChange={(value) => onChange({ ...service, lines: { ...service.lines, [line]: value } })}
            />
            <FieldLabel htmlFor={`${id}-${line}`}>
              {project.lines[line].level === 0
                ? t("foreman.reportsOnly", { line: t(`tasks:lines.${line}`) })
                : t(`tasks:lines.${line}`)}
            </FieldLabel>
          </Field>
        ))}
        <p className="text-mute">
          {t("foreman.limits", { reviews: limits.maxReviewsPerProject, runs: limits.maxRunsPerProject })}
        </p>
        <Button asChild className="text-primary-text self-start px-0" variant="link">
          <Link search={{ tab: "config" }} to="/team/foreman">
            {t("foreman.changeLimits")}
          </Link>
        </Button>
      </CardContent>
    </Card>
  );
}
