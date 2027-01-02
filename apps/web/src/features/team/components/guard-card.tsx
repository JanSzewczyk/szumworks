import {
  Avatar,
  AvatarFallback,
  Button,
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
  Switch
} from "@szum-tech/design-system";
import type { Check } from "@szumworks/shared/schemas/check";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { CheckStateBadge, useSetGuard } from "~/features/schedule";

type GuardCardProps = {
  projectId: string;
  checks: Array<Check>;
};

/** The first built-in member: a fixed set of checks, no model. */
export function GuardCard({ projectId, checks }: GuardCardProps) {
  const { t } = useTranslation(["team", "schedule"]);
  const enabled = checks.some((check) => check.enabled);

  const toggle = useSetGuard(projectId);

  return (
    <Card>
      <CardHeader className="flex items-center gap-3">
        <Avatar size="lg">
          <AvatarFallback>SP</AvatarFallback>
        </Avatar>
        <div className="flex flex-col">
          <CardTitle>{t("guard.title")}</CardTitle>
          <span className="text-mute">{t("guard.hint")}</span>
        </div>
        <CardAction className="ml-auto">
          <Switch aria-label={t("guard.enabled")} checked={enabled} onCheckedChange={(value) => toggle.mutate(value)} />
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        <ul className="flex flex-col gap-1">
          {checks.map((check) => (
            <li className="text-body-sm flex flex-wrap items-center gap-2" key={check.kind}>
              {t(`schedule:checks.${check.kind}`)}
              {check.enabled ? (
                <CheckStateBadge check={check} />
              ) : (
                <span className="text-muted-foreground">{t("schedule:off")}</span>
              )}
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap gap-x-6">
          <Button asChild className="text-primary-text px-0" variant="link">
            <Link to="/team/guard">{t("guard.view")}</Link>
          </Button>
          <Button asChild className="text-primary-text px-0" variant="link">
            <Link to="/schedule">{t("schedule:title")}</Link>
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
